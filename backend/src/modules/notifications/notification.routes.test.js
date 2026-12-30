// In-app notifications: device-scoped reads, mark read. Run: npm test
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const state = { calls: {}, listResult: [], updateCount: 1, preacherDevices: [] };

const prismaStub = {
  notification: {
    findMany: async (args) => { state.calls.findMany = args; return state.listResult; },
    findFirst: async (args) => ({ id: args.where.id, deviceId: args.where.deviceId, readAt: new Date() }),
    updateMany: async (args) => { state.calls.updateMany = args; return { count: state.updateCount }; },
    createMany: async (args) => { state.calls.createMany = args; return { count: args.data.length }; },
    count: async (args) => { state.calls.count = args; return 3; },
  },
  preacher: {
    findMany: async (args) => { state.calls.preacherFindMany = args; return state.preacherDevices; },
  },
};

const prismaPath = require.resolve('../../lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: prismaStub };

const routes = require('./notification.routes');
const service = require('./notification.service');
const app = express();
app.use(express.json());
app.use('/api/notifications', routes);
app.use((err, req, res, _next) => res.status(err.status || 500).json({ success: false, message: err.message }));

let server;
let base;
const DEVICE = { 'x-device-id': 'device-abc' };

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  state.calls = {};
  state.listResult = [];
  state.updateCount = 1;
  state.preacherDevices = [];
});

async function get(path, headers = {}) {
  const res = await fetch(base + path, { headers });
  return { status: res.status, body: await res.json() };
}
async function post(path, { headers = {}, body = {} } = {}) {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

test('GET / requires a device identity', async () => {
  const { status } = await get('/api/notifications');
  assert.equal(status, 401);
});

test('GET / returns only this device\'s notifications, newest first', async () => {
  state.listResult = [{ id: 'n1', type: 'GROUP_JOIN' }];
  const { status, body } = await get('/api/notifications', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data.length, 1);
  assert.equal(state.calls.findMany.where.deviceId, 'device-abc');
  assert.deepEqual(state.calls.findMany.orderBy, { createdAt: 'desc' });
});

test('POST /:id/read marks only the owner\'s notification', async () => {
  const { status } = await post('/api/notifications/n1/read', { headers: DEVICE });
  assert.equal(status, 200);
  assert.equal(state.calls.updateMany.where.deviceId, 'device-abc');
  assert.equal(state.calls.updateMany.where.id, 'n1');
});

test('POST /:id/read returns 404 when not owned by this device', async () => {
  state.updateCount = 0;
  const { status } = await post('/api/notifications/n1/read', { headers: DEVICE });
  assert.equal(status, 404);
});

test('POST /read-all marks every unread notification for this device', async () => {
  const { status } = await post('/api/notifications/read-all', { headers: DEVICE });
  assert.equal(status, 200);
  assert.equal(state.calls.updateMany.where.deviceId, 'device-abc');
  assert.equal(state.calls.updateMany.where.readAt, null);
});

test('notifyPreachers fans out to approved preacher devices only', async () => {
  state.preacherDevices = [{ deviceId: 'd1' }, { deviceId: 'd2' }];
  await service.notifyPreachers({ type: 'PRAYER_REQUEST', title: 't', body: 'b' });
  assert.deepEqual(state.calls.createMany.data.map((n) => n.deviceId), ['d1', 'd2']);
});

test('notifyPreachers can exclude the acting device', async () => {
  state.preacherDevices = [{ deviceId: 'd1' }, { deviceId: 'd2' }];
  await service.notifyPreachers(
    { type: 'PRAYER_CLAIMED', title: 't', body: 'b' },
    { excludeDeviceId: 'd1' },
  );
  assert.deepEqual(state.calls.createMany.data.map((n) => n.deviceId), ['d2']);
});

test('notifyMany never targets empty/blank device ids', async () => {
  await service.notifyMany(['d1', null, '', 'd1'], { type: 'X', title: 't', body: 'b' });
  assert.deepEqual(state.calls.createMany.data.map((n) => n.deviceId), ['d1']);
});

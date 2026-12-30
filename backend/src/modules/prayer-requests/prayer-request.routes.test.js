// Prayer request claim workflow + pastor auth. Run: npm test
process.env.JWT_SECRET = 'test-secret';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const state = {
  preacher: null,
  rows: {},
  calls: {},
  listResult: [],
  claimCount: 1,
  notified: [],
};

const prismaStub = {
  preacher: {
    findFirst: async (args) => { state.calls.preacherFindFirst = args; return state.preacher; },
    findMany: async (args) => {
      state.calls.preacherFindMany = args;
      return state.preacherDevices ?? [];
    },
  },
  prayerRequest: {
    create: async (args) => {
      state.calls.create = args;
      return { id: 'pr-1', status: 'NEW', ...args.data };
    },
    findMany: async (args) => { state.calls.findMany = args; return state.listResult; },
    findUnique: async (args) => state.rows[args.where.id] ?? null,
    updateMany: async (args) => {
      state.calls.updateMany = args;
      return { count: state.claimCount };
    },
    update: async (args) => {
      state.calls.update = args;
      const row = { ...(state.rows[args.where.id] || { id: args.where.id }), ...args.data };
      return row;
    },
  },
  notification: {
    createMany: async (args) => { state.calls.notificationCreateMany = args; state.notified.push(args); return { count: args.data.length }; },
  },
};

const prismaPath = require.resolve('../../lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: prismaStub };

const routes = require('./prayer-request.routes');
const app = express();
app.use(express.json());
app.use('/api/prayer-requests', routes);
app.use((err, req, res, _next) => res.status(err.status || 500).json({ success: false, message: err.message }));

let server;
let base;
const DEVICE = { 'x-device-id': 'device-abc' };
const PASTOR = { id: 'p1', name: 'Rev. Patrick', status: 'APPROVED' };
const adminToken = () => ({ Authorization: `Bearer ${jwt.sign({ adminId: 1 }, 'test-secret')}` });

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  state.preacher = null;
  state.rows = {};
  state.calls = {};
  state.listResult = [];
  state.claimCount = 1;
  state.notified = [];
  state.preacherDevices = null;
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

test('GET / rejects callers with no identity', async () => {
  const { status } = await get('/api/prayer-requests');
  assert.equal(status, 401);
});

test('GET / rejects a device with no approved preacher profile', async () => {
  const { status } = await get('/api/prayer-requests', DEVICE);
  assert.equal(status, 403);
});

test('GET / works for an approved preacher and passes status filter', async () => {
  state.preacher = PASTOR;
  state.listResult = [{ id: 'pr-1', status: 'NEW', message: 'x' }];
  const { status, body } = await get('/api/prayer-requests?status=NEW', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data.length, 1);
  assert.deepEqual(state.calls.findMany.where, { status: 'NEW' });
});

test('GET / works with an admin JWT', async () => {
  const { status } = await get('/api/prayer-requests', adminToken());
  assert.equal(status, 200);
});

test('claim: first pastor claims atomically (NEW -> CHECKED with their name)', async () => {
  state.preacher = PASTOR;
  state.rows['pr-1'] = { id: 'pr-1', status: 'CHECKED', claimedBy: 'Rev. Patrick' };
  const { status, body } = await post('/api/prayer-requests/pr-1/claim', { headers: DEVICE });
  assert.equal(status, 200);
  assert.deepEqual(state.calls.updateMany.where, { id: 'pr-1', status: 'NEW' });
  assert.equal(state.calls.updateMany.data.claimedBy, 'Rev. Patrick');
  assert.equal(state.calls.updateMany.data.status, 'CHECKED');
  assert.equal(body.data.claimedBy, 'Rev. Patrick');
});

test('claim: second pastor gets 409 naming who already claimed it', async () => {
  state.preacher = PASTOR;
  state.claimCount = 0; // atomic update matched nothing
  state.rows['pr-1'] = { id: 'pr-1', status: 'CHECKED', claimedBy: 'Rev. John' };
  const { status, body } = await post('/api/prayer-requests/pr-1/claim', { headers: DEVICE });
  assert.equal(status, 409);
  assert.ok(body.message.includes('Rev. John'), body.message);
  assert.equal(body.data.claimedBy, 'Rev. John');
});

test('claim: other pastors get a notification, claimer does not', async () => {
  state.preacher = PASTOR;
  state.rows['pr-1'] = { id: 'pr-1', status: 'CHECKED', claimedBy: 'Rev. Patrick' };
  state.preacherDevices = [{ deviceId: 'device-abc' }, { deviceId: 'device-other' }];
  await post('/api/prayer-requests/pr-1/claim', { headers: DEVICE });
  const call = state.calls.notificationCreateMany;
  assert.ok(call, 'notification.createMany not called');
  assert.deepEqual(call.data.map((n) => n.deviceId), ['device-other']);
  assert.equal(call.data[0].type, 'PRAYER_CLAIMED');
});

test('prayed: marks the request PRAYED_FOR', async () => {
  state.preacher = PASTOR;
  state.rows['pr-1'] = { id: 'pr-1', status: 'CHECKED' };
  const { status, body } = await post('/api/prayer-requests/pr-1/prayed', { headers: DEVICE });
  assert.equal(status, 200);
  assert.equal(state.calls.update.data.status, 'PRAYED_FOR');
  assert.equal(body.data.status, 'PRAYED_FOR');
});

test('create: public submit works and notifies all approved preachers', async () => {
  state.preacherDevices = [{ deviceId: 'd1' }, { deviceId: 'd2' }];
  const { status, body } = await post('/api/prayer-requests', {
    body: { message: 'Please pray for my mother', deviceId: 'member-1' },
  });
  assert.equal(status, 201);
  assert.equal(body.data.message, 'Please pray for my mother');
  const call = state.calls.notificationCreateMany;
  assert.ok(call, 'notification.createMany not called');
  assert.deepEqual(call.data.map((n) => n.deviceId), ['d1', 'd2']);
  assert.equal(call.data[0].type, 'PRAYER_REQUEST');
});

test('create: message is required', async () => {
  const { status } = await post('/api/prayer-requests', { body: { deviceId: 'm' } });
  assert.equal(status, 400);
});

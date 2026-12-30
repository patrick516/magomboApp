// Testimonies: instant publish + global read/archive/delete. Run: npm test
process.env.JWT_SECRET = 'test-secret';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const state = { preacher: null, rows: {}, calls: {}, listResult: [] };

const prismaStub = {
  preacher: {
    findFirst: async (args) => { state.calls.preacherFindFirst = args; return state.preacher; },
  },
  testimony: {
    create: async (args) => {
      state.calls.create = args;
      return { id: 't1', ...args.data };
    },
    findMany: async (args) => { state.calls.findMany = args; return state.listResult; },
    findUnique: async (args) => state.rows[args.where.id] ?? null,
    update: async (args) => {
      state.calls.update = args;
      const row = { ...(state.rows[args.where.id] || { id: args.where.id }), ...args.data };
      return row;
    },
    delete: async (args) => { state.calls.delete = args; return { id: args.where.id }; },
  },
};

const prismaPath = require.resolve('../../lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: prismaStub };

const routes = require('./testimony.routes');
const app = express();
app.use(express.json());
app.use('/api/testimonies', routes);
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
async function patch(path, { headers = {}, body = {} } = {}) {
  const res = await fetch(base + path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
async function del(path, headers = {}) {
  const res = await fetch(base + path, { method: 'DELETE', headers });
  return { status: res.status, body: await res.json() };
}

test('create: publishes instantly (APPROVED, not PENDING)', async () => {
  const { status, body } = await post('/api/testimonies', {
    body: { message: 'God healed my mother', authorName: 'Mary', deviceId: 'd1' },
  });
  assert.equal(status, 201);
  assert.equal(body.data.status, 'APPROVED');
  assert.equal(state.calls.create.data.status, 'APPROVED');
});

test('member list: filters out archived testimonies', async () => {
  const { status } = await get('/api/testimonies');
  assert.equal(status, 200);
  assert.deepEqual(state.calls.findMany.where, { archivedAt: null });
});

test('admin/all: rejects callers with no identity', async () => {
  const { status } = await get('/api/testimonies/admin/all');
  assert.equal(status, 401);
});

test('admin/all: rejects a device with no approved preacher', async () => {
  const { status } = await get('/api/testimonies/admin/all', DEVICE);
  assert.equal(status, 403);
});

test('admin/all: approved preacher sees everything incl. archived (with date filter)', async () => {
  state.preacher = PASTOR;
  state.listResult = [{ id: 't1' }, { id: 't2' }];
  const { status, body } = await get('/api/testimonies/admin/all?from=2026-12-01&to=2026-12-31', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data.length, 2);
  const where = state.calls.findMany.where;
  assert.ok(where.createdAt.gte instanceof Date);
  assert.ok(where.createdAt.lte instanceof Date);
});

test('admin/all: admin JWT still works', async () => {
  const { status } = await get('/api/testimonies/admin/all', adminToken());
  assert.equal(status, 200);
});

test('read: marks globally (readAt set) for an approved preacher', async () => {
  state.preacher = PASTOR;
  state.rows['t1'] = { id: 't1', readAt: null };
  const { status, body } = await patch('/api/testimonies/t1/read', { headers: DEVICE });
  assert.equal(status, 200);
  assert.ok(state.calls.update.data.readAt instanceof Date);
  assert.ok(body.data.readAt);
});

test('read: unknown testimony is 404', async () => {
  state.preacher = PASTOR;
  const { status } = await patch('/api/testimonies/nope/read', { headers: DEVICE });
  assert.equal(status, 404);
});

test('archive: hides from members but keeps the row (archivedAt set)', async () => {
  state.preacher = PASTOR;
  state.rows['t1'] = { id: 't1', archivedAt: null };
  const { status } = await patch('/api/testimonies/t1/archive', {
    headers: DEVICE, body: { archived: true },
  });
  assert.equal(status, 200);
  assert.ok(state.calls.update.data.archivedAt instanceof Date);
});

test('archive: unarchive clears archivedAt', async () => {
  state.preacher = PASTOR;
  state.rows['t1'] = { id: 't1', archivedAt: new Date() };
  await patch('/api/testimonies/t1/archive', { headers: DEVICE, body: { archived: false } });
  assert.equal(state.calls.update.data.archivedAt, null);
});

test('delete: approved preacher can delete; unknown is 404', async () => {
  state.preacher = PASTOR;
  state.rows['t1'] = { id: 't1' };
  const { status } = await del('/api/testimonies/t1', DEVICE);
  assert.equal(status, 200);
  assert.equal(state.calls.delete.where.id, 't1');

  const missing = await del('/api/testimonies/nope', DEVICE);
  assert.equal(missing.status, 404);
});

test('delete: rejected without identity', async () => {
  const { status } = await del('/api/testimonies/t1');
  assert.equal(status, 401);
});

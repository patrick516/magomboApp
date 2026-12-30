// Monthly Insights report: auth + month scoping. Run: npm test
process.env.JWT_SECRET = 'test-secret';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const state = { preacher: null, calls: {}, prayerGroups: [] };

const inRange = (args) => {
  (state.calls.rangeChecks ??= []).push(args);
  return args;
};

const prismaStub = {
  preacher: {
    findFirst: async (args) => { state.calls.preacherFindFirst = args; return state.preacher; },
  },
  prayerRequest: {
    groupBy: async (args) => { state.calls.prayerGroupBy = args; return state.prayerGroups; },
  },
  testimony: { count: async () => 0 },
  appDevice: { count: async () => 0 },
  groupMembership: { count: async () => 0 },
  groupPost: { count: async () => 0 },
  groupComment: { count: async () => 0 },
  liveSession: { findMany: async () => [] },
  sermon: { count: async () => 0 },
  preaching: { count: async () => 0 },
  donation: { aggregate: async () => ({ _sum: { amount: 0 }, _count: 0 }) },
  announcement: { count: async () => 0 },
};

const prismaPath = require.resolve('../../lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: prismaStub };

const routes = require('./analytics.routes');
const app = express();
app.use(express.json());
app.use('/api/analytics', routes);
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
  state.calls = {};
  state.prayerGroups = [];
});

async function get(path, headers = {}) {
  const res = await fetch(base + path, { headers });
  return { status: res.status, body: await res.json() };
}

test('monthly: rejects callers with no identity', async () => {
  const { status } = await get('/api/analytics/monthly?month=2026-12');
  assert.equal(status, 401);
});

test('monthly: rejects a device with no approved preacher', async () => {
  const { status } = await get('/api/analytics/monthly?month=2026-12', DEVICE);
  assert.equal(status, 403);
});

test('monthly: rejects a malformed month', async () => {
  state.preacher = PASTOR;
  const { status, body } = await get('/api/analytics/monthly?month=December', DEVICE);
  assert.equal(status, 400);
  assert.ok(body.message.includes('YYYY-MM'));
});

test('monthly: approved preacher gets the report scoped to the month', async () => {
  state.preacher = PASTOR;
  state.prayerGroups = [
    { status: 'NEW', _count: 5 },
    { status: 'CHECKED', _count: 2 },
    { status: 'PRAYED_FOR', _count: 3 },
  ];
  const { status, body } = await get('/api/analytics/monthly?month=2026-12', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data.month, '2026-12');
  assert.deepEqual(body.data.prayerRequests, { new: 5, checked: 2, done: 3, total: 10 });

  // the groupBy must filter on the calendar month (Dec 1 .. Jan 1)
  const where = state.calls.prayerGroupBy.where;
  const gte = where.createdAt.gte;
  const lt = where.createdAt.lt;
  assert.equal(gte.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(lt.toISOString(), '2027-01-01T00:00:00.000Z');
});

test('monthly: admin JWT works too', async () => {
  const { status } = await get('/api/analytics/monthly?month=2026-11', adminToken());
  assert.equal(status, 200);
});

test('monthly: defaults to the current month when none given', async () => {
  state.preacher = PASTOR;
  const { status, body } = await get('/api/analytics/monthly', DEVICE);
  assert.equal(status, 200);
  assert.match(body.data.month, /^\d{4}-\d{2}$/);
});

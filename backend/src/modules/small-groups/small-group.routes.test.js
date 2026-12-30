// Small groups: exclusivity rule, device auth, member counts, join notifies.
// Run: npm test
process.env.JWT_SECRET = 'test-secret';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const state = {
  preacher: null,
  group: null,
  exclusiveConflict: null,
  alreadyMember: null,
  members: [],
  calls: {},
};

const prismaStub = {
  preacher: {
    findFirst: async (args) => { state.calls.preacherFindFirst = args; return state.preacher; },
  },
  smallGroup: {
    findMany: async (args) => {
      state.calls.groupFindMany = args;
      return [{ id: 'g1', name: 'Youth Group', isExclusive: true, _count: { memberships: 4 } }];
    },
    findUnique: async (args) => {
      state.calls.groupFindUnique = args;
      if (args.where.id === 'missing') return null;
      return state.group ?? { id: args.where.id, name: 'Youth Group', isExclusive: false };
    },
    create: async (args) => { state.calls.groupCreate = args; return { id: 'g9', ...args.data }; },
    update: async (args) => { state.calls.groupUpdate = args; return { id: args.where.id, ...args.data }; },
    delete: async (args) => { state.calls.groupDelete = args; return { id: args.where.id }; },
  },
  groupMembership: {
    findUnique: async (args) => state.alreadyMember ?? null,
    findFirst: async (args) => {
      state.calls.membershipFindFirst = args;
      return state.exclusiveConflict;
    },
    findMany: async (args) => { state.calls.membershipFindMany = args; return state.members; },
    upsert: async (args) => { state.calls.membershipUpsert = args; return { groupId: 'g1', ...args.data }; },
    deleteMany: async (args) => { state.calls.membershipDeleteMany = args; return { count: 1 }; },
    count: async () => 0,
  },
  groupPost: {
    findMany: async () => [],
    create: async (args) => { state.calls.postCreate = args; return { id: 'p1', ...args.data }; },
    deleteMany: async () => ({ count: 0 }),
  },
  groupComment: {
    create: async (args) => ({ id: 'c1', ...args.data }),
    deleteMany: async () => ({ count: 0 }),
    findMany: async () => [],
  },
  notification: {
    createMany: async (args) => { state.calls.notificationCreateMany = args; return { count: args.data.length }; },
  },
};

const prismaPath = require.resolve('../../lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: prismaStub };

const routes = require('./small-group.routes');
const app = express();
app.use(express.json());
app.use('/api/small-groups', routes);
app.use((err, req, res, _next) => res.status(err.status || 500).json({ success: false, message: err.message }));

let server;
let base;
const DEVICE = { 'x-device-id': 'device-abc' };
const adminToken = () => ({ Authorization: `Bearer ${jwt.sign({ adminId: 1 }, 'test-secret')}` });

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  state.preacher = null;
  state.group = null;
  state.exclusiveConflict = null;
  state.alreadyMember = null;
  state.members = [];
  state.calls = {};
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

test('list: includes member counts (_count)', async () => {
  const { status, body } = await get('/api/small-groups');
  assert.equal(status, 200);
  assert.deepEqual(state.calls.groupFindMany.include, {
    _count: { select: { memberships: true } },
  });
  assert.equal(body.data[0]._count.memberships, 4);
});

test('join: requires x-device-id', async () => {
  const { status } = await post('/api/small-groups/g1/join', {
    body: { deviceId: 'device-abc', memberName: 'Mary' },
  });
  assert.equal(status, 401);
});

test('join: body deviceId must match the header', async () => {
  const { status } = await post('/api/small-groups/g1/join', {
    headers: DEVICE,
    body: { deviceId: 'someone-else', memberName: 'Mary' },
  });
  assert.equal(status, 403);
});

test('join: exclusive conflict returns 409 with the current group', async () => {
  state.group = { id: 'g1', name: 'Youth Group', isExclusive: true };
  state.exclusiveConflict = {
    groupId: 'g2',
    group: { id: 'g2', name: "Women's Group" },
  };
  const { status, body } = await post('/api/small-groups/g1/join', {
    headers: DEVICE,
    body: { deviceId: 'device-abc', memberName: 'Mary' },
  });
  assert.equal(status, 409);
  assert.ok(body.message.includes("Women's Group"), body.message);
  assert.equal(body.currentGroup.id, 'g2');
  assert.equal(state.calls.membershipUpsert, undefined);
});

test('join: allowed when the device is not in another exclusive group; members notified', async () => {
  state.group = { id: 'g1', name: 'Youth Group', isExclusive: true };
  state.members = [{ deviceId: 'other-1' }, { deviceId: 'other-2' }];
  const { status } = await post('/api/small-groups/g1/join', {
    headers: DEVICE,
    body: { deviceId: 'device-abc', memberName: 'Youthful' },
  });
  assert.equal(status, 201);
  const call = state.calls.notificationCreateMany;
  assert.ok(call, 'join must notify existing members');
  assert.deepEqual(call.data.map((n) => n.deviceId), ['other-1', 'other-2']);
  assert.equal(call.data[0].type, 'GROUP_JOIN');
});

test('join: re-joining does not re-notify members', async () => {
  state.group = { id: 'g1', name: 'Youth Group', isExclusive: false };
  state.alreadyMember = { groupId: 'g1', deviceId: 'device-abc' };
  state.members = [{ deviceId: 'other-1' }];
  const { status } = await post('/api/small-groups/g1/join', {
    headers: DEVICE,
    body: { deviceId: 'device-abc', memberName: 'Mary' },
  });
  assert.equal(status, 201);
  assert.equal(state.calls.notificationCreateMany, undefined);
});

test('join: unknown group is 404', async () => {
  const { status } = await post('/api/small-groups/missing/join', {
    headers: DEVICE,
    body: { deviceId: 'device-abc', memberName: 'Mary' },
  });
  assert.equal(status, 404);
});

test('create: admin can create an exclusive group', async () => {
  const { status, body } = await post('/api/small-groups', {
    headers: adminToken(),
    body: { name: 'Youth Group', isExclusive: true },
  });
  assert.equal(status, 201);
  assert.equal(state.calls.groupCreate.data.isExclusive, true);
  assert.equal(body.data.name, 'Youth Group');
});

test('create: rejected without admin token', async () => {
  const { status } = await post('/api/small-groups', { body: { name: 'X' } });
  assert.equal(status, 401);
});

test('PATCH: admin can edit a group incl. isExclusive', async () => {
  const { status } = await patch('/api/small-groups/g1', {
    headers: adminToken(),
    body: { name: 'Youth Group', isExclusive: true, meetingDay: 'Saturday' },
  });
  assert.equal(status, 200);
  assert.equal(state.calls.groupUpdate.data.isExclusive, true);
  assert.equal(state.calls.groupUpdate.data.meetingDay, 'Saturday');
});

test('delete: unknown group is 404 not 500', async () => {
  state.group = null;
  const { status } = await del('/api/small-groups/missing', adminToken());
  // findUnique returns the default row for non-missing ids; 'missing' returns null
  assert.equal(status, 404);
});

test('posts: require device identity', async () => {
  const { status } = await post('/api/small-groups/g1/posts', {
    body: { deviceId: 'device-abc', authorName: 'Mary', message: 'hi' },
  });
  assert.equal(status, 401);
});

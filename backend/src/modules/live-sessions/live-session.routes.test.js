// Role checks + "no stream key in member responses" tests for
// /api/live-sessions. Run: node --test src/modules/live-sessions/
process.env.JWT_SECRET = 'test-secret';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

// ---- prisma stub, installed before any app module is required ----
const state = { preacher: null, current: null, sessions: {}, calls: {}, endedSessions: [], recordings: [], playbackDown: false };

function project(row, select) {
  if (row == null || !select) return row;
  const out = {};
  for (const [key, spec] of Object.entries(select)) {
    if (spec === true) out[key] = row[key];
    else if (spec && typeof spec === 'object' && spec.select && row[key] != null) {
      out[key] = project(row[key], spec.select);
    }
  }
  return out;
}

const prismaStub = {
  setting: {
    // No playback/push settings configured in these tests.
    findUnique: async () => null,
    upsert: async (args) => ({ key: args.where.key, value: args.update.value ?? args.create.value }),
  },
  preacher: {
    findFirst: async (args) => {
      state.calls.preacherFindFirst = args;
      return state.preacher;
    },
  },
  liveSession: {
    updateMany: async (args) => {
      state.calls.updateMany = args;
      return { count: 0 };
    },
    create: async (args) => {
      state.calls.create = args;
      return project(
        { id: 'session-1', endedAt: null, startedAt: '2026-12-17T00:00:00.000Z', ...args.data },
        args.select,
      );
    },
    findUnique: async (args) => state.sessions[args.where.id] ?? null,
    update: async (args) => {
      state.calls.update = args;
      const row = { ...(state.sessions[args.where.id] || { id: args.where.id }), ...args.data };
      return project(row, args.select);
    },
    findFirst: async (args) => {
      state.calls.currentFindFirst = args;
      return project(state.current, args.select);
    },
    findMany: async (args) => {
      state.calls.sessionsFindMany = args;
      return state.endedSessions ?? [];
    },
  },
};

// ---- MediaMTX playback stub (:9996) — only the /list call is faked ----
const realFetch = global.fetch;
global.fetch = (url, opts) => {
  if (String(url).includes('9996/list')) {
    if (state.playbackDown) return Promise.reject(new Error('ECONNREFUSED'));
    return Promise.resolve(
      new Response(JSON.stringify(state.recordings), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  }
  return realFetch(url, opts);
};

const prismaPath = require.resolve('../../lib/prisma');
require.cache[prismaPath] = {
  id: prismaPath, filename: prismaPath, loaded: true, exports: prismaStub,
};

const routes = require('./live-session.routes');
const app = express();
app.use(express.json());
app.use('/api/live-sessions', routes);
app.use((err, req, res, _next) => {
  res.status(err.status || 500).json({ success: false, message: err.message });
});

let server;
let base;
const DEVICE = { 'x-device-id': 'device-abc' };
const PASTOR = { id: 'preacher-1', name: 'Rev. Test', status: 'APPROVED' };

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  state.preacher = null;
  state.current = null;
  state.sessions = {};
  state.calls = {};
  state.endedSessions = [];
  state.recordings = [];
  state.playbackDown = false;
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
const adminToken = () => ({ Authorization: `Bearer ${jwt.sign({ adminId: 1 }, 'test-secret')}` });

test('GET /current rejects callers with no device identity', async () => {
  const { status } = await get('/api/live-sessions/current');
  assert.equal(status, 401);
});

test('GET /current returns null when nobody is live', async () => {
  const { status, body } = await get('/api/live-sessions/current', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data, null);
  assert.deepEqual(state.calls.currentFindFirst.where, { status: 'LIVE' });
});

test('GET /current select excludes secret fields and a poisoned row cannot leak them', async () => {
  state.current = {
    id: 's1', preacherId: 'p1', title: 'Sermon', status: 'LIVE',
    facebookVideoUrl: 'https://www.facebook.com/video', startedAt: 'x', endedAt: null,
    // simulate a DB row containing a key — must never reach the client
    rtmpIngestUrl: 'rtmps://facebook.example:443/rtmp/SECRET-KEY',
    streamKey: 'SECRET-KEY',
  };
  const { status, body } = await get('/api/live-sessions/current', DEVICE);
  assert.equal(status, 200);
  const raw = JSON.stringify(body);
  assert.ok(!raw.includes('SECRET-KEY'), 'stream key leaked in /current response');
  assert.ok(!raw.includes('rtmpIngestUrl'));
  assert.equal(body.data.facebookVideoUrl, 'https://www.facebook.com/video');
  const select = state.calls.currentFindFirst.select;
  assert.ok(!('rtmpIngestUrl' in select) && !('streamKey' in select));
});

test('POST / rejects callers with no identity', async () => {
  const { status } = await post('/api/live-sessions', { body: { title: 'x' } });
  assert.equal(status, 401);
});

test('POST / rejects a device with no approved preacher profile', async () => {
  const { status, body } = await post('/api/live-sessions', {
    headers: DEVICE, body: { title: 'Sermon' },
  });
  assert.equal(status, 403);
  assert.ok(!body.message.includes('key'));
  // the middleware must look the preacher up by device AND approval status
  assert.deepEqual(state.calls.preacherFindFirst.where, { deviceId: 'device-abc', status: 'APPROVED' });
});

test('POST / as approved preacher: identity comes from middleware, not the body', async () => {
  state.preacher = PASTOR;
  const { status, body } = await post('/api/live-sessions', {
    headers: DEVICE,
    body: { preacherId: 'attacker-chosen-id', title: 'Sermon', facebookVideoUrl: 'https://fb.watch/abc' },
  });
  assert.equal(status, 201);
  assert.equal(state.calls.create.data.preacherId, 'preacher-1');
  assert.equal(state.calls.create.data.facebookVideoUrl, 'https://fb.watch/abc');
  assert.equal(body.data.title, 'Sermon');
  assert.ok(!JSON.stringify(body).includes('rtmpIngestUrl'));
});

test('POST / as admin JWT works without a device header', async () => {
  const { status } = await post('/api/live-sessions', {
    headers: adminToken(),
    body: { preacherId: 'preacher-9', title: 'Sermon' },
  });
  assert.equal(status, 201);
  assert.equal(state.calls.create.data.preacherId, 'preacher-9');
});

test('POST / with a bad admin token is rejected', async () => {
  const { status } = await post('/api/live-sessions', {
    headers: { Authorization: 'Bearer not-a-jwt' },
    body: { preacherId: 'p', title: 't' },
  });
  assert.equal(status, 401);
});

test('end: a pastor cannot end someone else\'s session', async () => {
  state.sessions.s1 = { id: 's1', preacherId: 'other-preacher', status: 'LIVE' };
  state.preacher = PASTOR;
  const { status } = await post('/api/live-sessions/s1/end', { headers: DEVICE });
  assert.equal(status, 403);
  assert.equal(state.calls.update, undefined);
});

test('end: a pastor ends their own session', async () => {
  state.sessions.s1 = { id: 's1', preacherId: 'preacher-1', status: 'LIVE' };
  state.preacher = PASTOR;
  const { status, body } = await post('/api/live-sessions/s1/end', { headers: DEVICE });
  assert.equal(status, 200);
  assert.equal(body.data.status, 'ENDED');
  assert.ok(body.data.endedAt);
});

test('end: an admin can end anyone\'s session', async () => {
  state.sessions.s1 = { id: 's1', preacherId: 'other-preacher', status: 'LIVE' };
  const { status } = await post('/api/live-sessions/s1/end', { headers: adminToken() });
  assert.equal(status, 200);
});

test('end: unknown session id is a 404', async () => {
  const { status } = await post('/api/live-sessions/nope/end', { headers: adminToken() });
  assert.equal(status, 404);
});

test('recordings: rejects callers with no device identity', async () => {
  const { status } = await get('/api/live-sessions/recordings');
  assert.equal(status, 401);
});

test('recordings: playback server down -> empty list, not a 500', async () => {
  state.playbackDown = true;
  const { status, body } = await get('/api/live-sessions/recordings', DEVICE);
  assert.equal(status, 200);
  assert.deepEqual(body.data, []);
});

test('recordings: rewrites loopback URLs to the public base and titles from nearest session', async () => {
  process.env.MEDIA_PLAYBACK_PUBLIC_URL = 'http://63.186.175.123:9996';
  state.recordings = [
    {
      start: '2026-12-19T06:06:23.444643Z',
      duration: 7.963,
      url: 'http://127.0.0.1:9996/get?duration=7.963&path=live&start=2026-12-19T06%3A06%3A23.444643Z',
    },
    {
      start: '2026-12-18T09:00:00.000Z',
      duration: 3600,
      url: 'http://127.0.0.1:9996/get?duration=3600&path=live&start=2026-12-18T09%3A00%3A00.000Z',
    },
  ];
  state.endedSessions = [
    { title: 'Sunday Service', startedAt: '2026-12-18T09:01:00.000Z', preacher: { name: 'Rev. Test' } },
  ];

  const { status, body } = await get('/api/live-sessions/recordings', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data.length, 2);
  // newest first
  assert.equal(body.data[0].start, '2026-12-19T06:06:23.444643Z');
  // loopback host replaced with the public base, path+query preserved
  assert.ok(body.data[0].videoUrl.startsWith('http://63.186.175.123:9996/get?'), body.data[0].videoUrl);
  assert.ok(!JSON.stringify(body.data).includes('127.0.0.1'));
  // no matching session -> no title; matching one gets title + preacher
  assert.equal(body.data[0].title, null);
  assert.equal(body.data[1].title, 'Sunday Service');
  assert.equal(body.data[1].preacherName, 'Rev. Test');
  delete process.env.MEDIA_PLAYBACK_PUBLIC_URL;
});

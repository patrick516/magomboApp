// Role checks + "no stream key in member responses" tests for
// /api/live-sessions. Run: node --test src/modules/live-sessions/
process.env.JWT_SECRET = 'test-secret';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

// ---- prisma stub, installed before any app module is required ----
const state = { preacher: null, current: null, sessions: {}, calls: {}, endedSessions: [], recordings: [], playbackDown: false, controlCalls: [], controlDown: false, controlStatus: 200 };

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

// ---- MediaMTX stubs: playback list (:9996) + control API (:9997) ----
const realFetch = global.fetch;
global.fetch = (url, opts) => {
  const s = String(url);
  if (s.includes('9996/list')) {
    if (state.playbackDown) return Promise.reject(new Error('ECONNREFUSED'));
    return Promise.resolve(
      new Response(JSON.stringify(state.recordings), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  }
  if (s.includes('9997')) {
    state.controlCalls.push({ url: s, method: opts?.method || 'GET' });
    if (state.controlDown) return Promise.reject(new Error('ECONNREFUSED'));
    return Promise.resolve(
      new Response(JSON.stringify(state.controlBody ?? {}), {
        status: state.controlStatus,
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
const service = require('./live-session.service');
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
  state.controlCalls = [];
  state.controlDown = false;
  state.controlStatus = 200;
  state.controlBody = {};
  delete process.env.INGEST_SERVER_URL;
  delete process.env.INGEST_STREAM_KEY;
  delete process.env.DEFAULT_PLAYBACK_URL;
  delete process.env.LIVE_PUBLISH_GRACE_MS;
  delete process.env.LIVE_PUBLISH_ABSENT_MS;
  delete process.env.LIVE_SESSION_MAX_HOURS;
  service._resetPublishStateForTests();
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
async function del(path, headers = {}) {
  const res = await fetch(base + path, { method: 'DELETE', headers });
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

// ---- discard-on-end + explicit recording deletion (control API :9997) ----

test('end with discardRecording deletes the session segments and reports the count', async () => {
  state.sessions.s1 = { id: 's1', preacherId: 'preacher-1', status: 'LIVE', startedAt: '2026-12-19T06:00:00.000Z' };
  state.preacher = PASTOR;
  state.recordings = [
    { start: '2026-12-19T06:06:23.444643Z', duration: 7.9, url: 'http://127.0.0.1:9996/get?a=1' },
    { start: '2026-12-19T06:10:00.000Z', duration: 30, url: 'http://127.0.0.1:9996/get?a=2' },
  ];
  const { status, body } = await post('/api/live-sessions/s1/end', {
    headers: DEVICE, body: { discardRecording: true },
  });
  assert.equal(status, 200);
  assert.equal(body.data.status, 'ENDED');
  assert.equal(body.data.recordingDiscarded, 2);
  assert.equal(state.controlCalls.length, 2);
  assert.ok(state.controlCalls.every((c) => c.method === 'DELETE'), 'control calls must be DELETE');
  assert.ok(state.controlCalls[0].url.includes('/v3/recordings/segments/delete?path=live'));
  assert.ok(state.controlCalls[0].url.includes('start=2026-12-19T06%3A06%3A23.444643Z'));
  // no stream-key-like field may leak into the response
  assert.ok(!('streamKey' in body.data) && !('rtmpIngestUrl' in body.data));
});

test('end without discardRecording never touches the control API', async () => {
  state.sessions.s1 = { id: 's1', preacherId: 'preacher-1', status: 'LIVE', startedAt: '2026-12-19T06:00:00.000Z' };
  state.preacher = PASTOR;
  state.recordings = [{ start: '2026-12-19T06:06:23.444643Z', duration: 7.9, url: 'http://127.0.0.1:9996/get?a=1' }];
  const { status, body } = await post('/api/live-sessions/s1/end', { headers: DEVICE });
  assert.equal(status, 200);
  assert.equal(body.data.status, 'ENDED');
  assert.equal(body.data.recordingDiscarded, undefined);
  assert.equal(state.controlCalls.length, 0);
});

test('end with discardRecording: control API down still ends the session (count 0)', async () => {
  state.sessions.s1 = { id: 's1', preacherId: 'preacher-1', status: 'LIVE', startedAt: '2026-12-19T06:00:00.000Z' };
  state.preacher = PASTOR;
  state.recordings = [{ start: '2026-12-19T06:06:23.444643Z', duration: 7.9, url: 'http://127.0.0.1:9996/get?a=1' }];
  state.controlDown = true;
  const { status, body } = await post('/api/live-sessions/s1/end', {
    headers: DEVICE, body: { discardRecording: true },
  });
  assert.equal(status, 200);
  assert.equal(body.data.status, 'ENDED');
  assert.equal(body.data.recordingDiscarded, 0);
});

test('DELETE /recordings rejects callers with no identity', async () => {
  const { status } = await del('/api/live-sessions/recordings');
  assert.equal(status, 401);
});

test('DELETE /recordings rejects a device with no approved preacher profile', async () => {
  const { status } = await del('/api/live-sessions/recordings', DEVICE);
  assert.equal(status, 403);
  assert.equal(state.controlCalls.length, 0);
});

test('DELETE /recordings?start= deletes exactly one segment (pastor)', async () => {
  state.preacher = PASTOR;
  state.recordings = [{ start: '2026-12-19T06:06:23.444643Z', duration: 7.9, url: 'http://127.0.0.1:9996/get?a=1' }];
  const { status, body } = await del('/api/live-sessions/recordings?start=2026-12-19T06:06:23.444643Z', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data.deleted, 1);
  assert.equal(state.controlCalls.length, 1);
  assert.equal(state.controlCalls[0].method, 'DELETE');
  assert.ok(state.controlCalls[0].url.includes('start=2026-12-19T06%3A06%3A23.444643Z'));
  // single delete must not need the playback list
  assert.ok(!state.controlCalls[0].url.includes('9996'));
});

test('DELETE /recordings?start= for a segment the server does not have -> 404', async () => {
  state.preacher = PASTOR;
  state.controlStatus = 404;
  const { status } = await del('/api/live-sessions/recordings?start=missing-start', DEVICE);
  assert.equal(status, 404);
});

test('DELETE /recordings (no start) deletes every segment (admin JWT)', async () => {
  state.recordings = [
    { start: '2026-12-19T06:06:23.444643Z', duration: 7.9, url: 'http://127.0.0.1:9996/get?a=1' },
    { start: '2026-12-18T09:00:00.000Z', duration: 60, url: 'http://127.0.0.1:9996/get?a=2' },
  ];
  const { status, body } = await del('/api/live-sessions/recordings', adminToken());
  assert.equal(status, 200);
  assert.equal(body.data.deleted, 2);
  assert.equal(state.controlCalls.length, 2);
});

test('DELETE /recordings (no start) with nothing recorded -> deleted: 0, no control calls', async () => {
  const { status, body } = await del('/api/live-sessions/recordings', adminToken());
  assert.equal(status, 200);
  assert.equal(body.data.deleted, 0);
  assert.equal(state.controlCalls.length, 0);
});

test('DELETE /recordings control API down -> 502 with a deployable hint', async () => {
  state.preacher = PASTOR;
  state.controlDown = true;
  const { status, body } = await del('/api/live-sessions/recordings?start=2026-12-19T06:06:23.444643Z', DEVICE);
  assert.equal(status, 502);
  assert.ok(body.message.includes('control API'), body.message);
  assert.ok(body.message.includes('MEDIAMTX_API_URL'), body.message);
});

test('DELETE /recordings (no start) playback list down -> 502, not a crash', async () => {
  state.playbackDown = true;
  const { status, body } = await del('/api/live-sessions/recordings', adminToken());
  assert.equal(status, 502);
  assert.ok(body.message.includes('recording list'), body.message);
});

test('DELETE /recordings with a bad start value -> 400', async () => {
  state.preacher = PASTOR;
  const { status } = await del('/api/live-sessions/recordings?start=', DEVICE);
  assert.equal(status, 400);
  assert.equal(state.controlCalls.length, 0);
});

// ---- env defaults: in-app watching with ZERO settings rows ----

test('start falls back to INGEST_SERVER_URL env and still hands the phone creds', async () => {
  process.env.LIVE_BROADCAST_ENABLED = 'true';
  process.env.INGEST_SERVER_URL = 'rtmp://63.186.175.123:1935/live';
  process.env.INGEST_STREAM_KEY = '';
  state.preacher = PASTOR;
  const { status, body } = await post('/api/live-sessions', {
    headers: DEVICE, body: { title: 'Sermon' },
  });
  assert.equal(status, 201);
  assert.equal(body.data.rtmpServerUrl, 'rtmp://63.186.175.123:1935/live');
  assert.equal(body.data.rtmpStreamKey, '');
  delete process.env.LIVE_BROADCAST_ENABLED;
});

test('start with nothing configured still creates the session (no creds, no crash)', async () => {
  process.env.LIVE_BROADCAST_ENABLED = 'true';
  state.preacher = PASTOR;
  const { status, body } = await post('/api/live-sessions', {
    headers: DEVICE, body: { title: 'Sermon' },
  });
  assert.equal(status, 201);
  assert.equal(body.data.rtmpServerUrl, undefined);
  delete process.env.LIVE_BROADCAST_ENABLED;
});

test('members get DEFAULT_PLAYBACK_URL env on /current with zero settings rows', async () => {
  process.env.DEFAULT_PLAYBACK_URL = 'http://63.186.175.123:8888/live/index.m3u8';
  state.current = {
    id: 's1', preacherId: 'p1', title: 'Sermon', status: 'LIVE',
    facebookVideoUrl: null, startedAt: 'x', endedAt: null,
    preacher: { id: 'p1', name: 'Rev. Test', position: null },
  };
  const { status, body } = await get('/api/live-sessions/current', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data.playbackUrl, 'http://63.186.175.123:8888/live/index.m3u8');
});

// ---- stale LIVE healing: members must never see a phantom banner ----

function liveRow(id, startedAt) {
  return {
    id, preacherId: 'p1', title: 'Sermon', status: 'LIVE',
    facebookVideoUrl: null, startedAt, endedAt: null,
    preacher: { id: 'p1', name: 'Rev. Test', position: null },
  };
}

test('a session LIVE for hours is force-ended and hidden from members', async () => {
  process.env.LIVE_SESSION_MAX_HOURS = '1';
  state.current = liveRow('stale-1', new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString());
  const { status, body } = await get('/api/live-sessions/current', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data, null, 'stale session must not be served');
  assert.deepEqual(state.calls.updateMany.where, { id: 'stale-1', status: 'LIVE' });
  assert.equal(state.calls.updateMany.data.status, 'ENDED');
});

test('a fresh session with no publisher on our media server is force-ended', async () => {
  process.env.INGEST_SERVER_URL = 'rtmp://127.0.0.1:1935/live';
  process.env.LIVE_PUBLISH_GRACE_MS = '0';
  process.env.LIVE_PUBLISH_ABSENT_MS = '0';
  state.controlBody = { items: [{ name: 'live', ready: false }] };
  state.current = liveRow('stale-2', new Date(Date.now() - 3 * 60 * 1000).toISOString());
  const { status, body } = await get('/api/live-sessions/current', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data, null, 'nobody is pushing — the banner must go away');
  assert.deepEqual(state.calls.updateMany.where, { id: 'stale-2', status: 'LIVE' });
});

test('a session whose stream IS publishing stays visible', async () => {
  process.env.INGEST_SERVER_URL = 'rtmp://127.0.0.1:1935/live';
  process.env.LIVE_PUBLISH_GRACE_MS = '0';
  state.controlBody = { items: [{ name: 'live', ready: true }] };
  state.current = liveRow('live-1', new Date(Date.now() - 3 * 60 * 1000).toISOString());
  const { status, body } = await get('/api/live-sessions/current', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data.id, 'live-1');
  assert.equal(state.calls.updateMany, undefined, 'a healthy session must not be ended');
});

test('control API down -> the session stays visible (never break watching)', async () => {
  process.env.INGEST_SERVER_URL = 'rtmp://127.0.0.1:1935/live';
  process.env.LIVE_PUBLISH_GRACE_MS = '0';
  process.env.LIVE_PUBLISH_ABSENT_MS = '0';
  state.controlDown = true;
  state.current = liveRow('live-2', new Date(Date.now() - 3 * 60 * 1000).toISOString());
  const { status, body } = await get('/api/live-sessions/current', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data.id, 'live-2');
  assert.equal(state.calls.updateMany, undefined);
});

test('an external (non-self-hosted) ingest target is never publisher-checked', async () => {
  process.env.INGEST_SERVER_URL = 'rtmps://live-api-s.facebook.com:443/rtmp/';
  process.env.LIVE_PUBLISH_GRACE_MS = '0';
  state.current = liveRow('live-3', new Date(Date.now() - 3 * 60 * 1000).toISOString());
  const { status, body } = await get('/api/live-sessions/current', DEVICE);
  assert.equal(status, 200);
  assert.equal(body.data.id, 'live-3');
  assert.equal(state.controlCalls.length, 0, 'no control API call for external ingest');
});

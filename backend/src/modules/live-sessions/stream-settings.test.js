// Stream-settings security tests: admin-only, encrypted at rest, masked
// read, and the key never appearing in member responses or error bodies.
// Run: node --test src/modules/live-sessions/
process.env.JWT_SECRET = 'test-secret';
delete process.env.LIVE_BROADCAST_ENABLED;

const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const SECRET_KEY = 'EAABsbsecretkey123456';

const state = { settings: new Map(), current: null, preacher: null, calls: {} };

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
    upsert: async (args) => {
      const key = args.where.key;
      const value = args.update.value ?? args.create.value;
      state.settings.set(key, value);
      return { key, value };
    },
    findUnique: async (args) =>
      state.settings.has(args.where.key)
        ? { key: args.where.key, value: state.settings.get(args.where.key) }
        : null,
  },
  preacher: {
    findFirst: async (args) => {
      state.calls.preacherFindFirst = args;
      return state.preacher;
    },
  },
  liveSession: {
    updateMany: async () => ({ count: 0 }),
    create: async (args) => {
      state.calls.create = args;
      return project(
        { id: 'session-1', endedAt: null, startedAt: '2026-12-17T00:00:00.000Z', ...args.data },
        args.select,
      );
    },
    findUnique: async () => null,
    update: async (args) => project({ id: args.where.id, ...args.data }, args.select),
    findFirst: async (args) => {
      state.calls.currentFindFirst = args;
      return project(state.current, args.select);
    },
  },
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
const adminAuth = () => ({ Authorization: `Bearer ${jwt.sign({ adminId: 1 }, 'test-secret')}` });

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  state.settings = new Map();
  state.current = null;
  state.preacher = PASTOR;
  state.calls = {};
  delete process.env.LIVE_BROADCAST_ENABLED;
});
afterEach(() => delete process.env.LIVE_BROADCAST_ENABLED);

async function req(path, { method = 'GET', headers = {}, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, text, body: text ? JSON.parse(text) : null };
}

async function configureSettings() {
  return req('/api/live-sessions/settings/facebook', {
    method: 'PUT',
    headers: adminAuth(),
    body: {
      serverUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
      streamKey: SECRET_KEY,
    },
  });
}

test('PUT settings rejects callers without an admin token', async () => {
  const { status } = await req('/api/live-sessions/settings/facebook', {
    method: 'PUT',
    body: { serverUrl: 'rtmps://x/rtmp/', streamKey: SECRET_KEY },
  });
  assert.equal(status, 401);
});

test('PUT settings rejects a bad admin token', async () => {
  const { status } = await req('/api/live-sessions/settings/facebook', {
    method: 'PUT',
    headers: { Authorization: 'Bearer nope' },
    body: { serverUrl: 'rtmps://x/rtmp/', streamKey: SECRET_KEY },
  });
  assert.equal(status, 401);
});

test('PUT settings encrypts the key at rest and masks it in the response', async () => {
  const { status, text } = await configureSettings();
  assert.equal(status, 200);

  const stored = state.settings.get('facebook_stream_key');
  assert.ok(stored, 'key row was written');
  assert.ok(!stored.includes(SECRET_KEY), 'plaintext key stored in DB!');
  assert.ok(!stored.includes('EAABsb'), 'plaintext prefix stored in DB!');
  assert.match(stored, /^[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/, 'iv.tag.ciphertext format');

  assert.ok(!text.includes(SECRET_KEY), 'full key leaked in PUT response');
  assert.ok(text.includes(SECRET_KEY.slice(-4)), 'last 4 chars expected in mask');
  assert.ok(text.includes('••••'), 'masked form expected');
});

test('PUT settings rejects a non-RTMP server URL without echoing the key', async () => {
  const { status, text } = await req('/api/live-sessions/settings/facebook', {
    method: 'PUT',
    headers: adminAuth(),
    body: { serverUrl: 'https://not-rtmp.example', streamKey: SECRET_KEY },
  });
  assert.equal(status, 400);
  assert.ok(!text.includes(SECRET_KEY), 'key echoed in error message');
});

test('GET settings returns the key masked, never in full', async () => {
  await configureSettings();
  const { status, text } = await req('/api/live-sessions/settings/facebook', {
    headers: adminAuth(),
  });
  assert.equal(status, 200);
  assert.ok(!text.includes(SECRET_KEY), 'full key in GET response');
  assert.ok(text.includes(SECRET_KEY.slice(-4)), 'last 4 chars expected in mask');
  assert.ok(text.includes('rtmps://live-api-s.facebook.com'), 'server url should be readable');
});

test('GET settings rejects callers without an admin token', async () => {
  const { status } = await req('/api/live-sessions/settings/facebook');
  assert.equal(status, 401);
});

test('start returns the full key to the starter ONLY when the feature flag is on', async () => {
  await configureSettings();
  process.env.LIVE_BROADCAST_ENABLED = 'true';
  const { status, text } = await req('/api/live-sessions', {
    method: 'POST',
    headers: DEVICE,
    body: { title: 'Sermon' },
  });
  assert.equal(status, 201);
  assert.ok(text.includes(SECRET_KEY), 'starter must receive the key to push video');
  assert.ok(text.includes('rtmps://live-api-s.facebook.com'));
});

test('start omits the key entirely when the feature flag is off (default)', async () => {
  await configureSettings();
  const { status, text } = await req('/api/live-sessions', {
    method: 'POST',
    headers: DEVICE,
    body: { title: 'Sermon' },
  });
  assert.equal(status, 201);
  assert.ok(!text.includes(SECRET_KEY));
  assert.ok(!text.includes('rtmpStreamKey'));
});

test('member /current never contains the key, even with settings configured and flag on', async () => {
  await configureSettings();
  process.env.LIVE_BROADCAST_ENABLED = 'true';
  state.current = {
    id: 's1', preacherId: 'preacher-1', title: 'Sermon', status: 'LIVE',
    facebookVideoUrl: null, startedAt: 'x', endedAt: null,
    preacher: { id: 'preacher-1', name: 'Rev. Test', position: null },
  };
  const { status, text } = await req('/api/live-sessions/current', { headers: DEVICE });
  assert.equal(status, 200);
  assert.ok(!text.includes(SECRET_KEY), 'key leaked to a member!');
  assert.ok(!text.includes('rtmpStreamKey') && !text.includes('rtmpServerUrl'));
  assert.ok(!text.includes('facebook_stream_key'));
});

test('service select for /current never asks the DB for secret-like fields', async () => {
  await req('/api/live-sessions/current', { headers: DEVICE });
  const select = state.calls.currentFindFirst.select;
  for (const forbidden of ['rtmpStreamKey', 'rtmpServerUrl', 'streamKey', 'rtmpIngestUrl']) {
    assert.ok(!(forbidden in select), `${forbidden} in member select`);
  }
});

test('PUT settings accepts an empty streamKey (local media server, no secret)', async () => {
  const { status, text } = await req('/api/live-sessions/settings/facebook', {
    method: 'PUT',
    headers: adminAuth(),
    body: { serverUrl: 'rtmp://63.186.175.123:1935/live', streamKey: '' },
  });
  assert.equal(status, 200);
  assert.ok(text.includes('"streamKeyMasked":""'), 'empty mask expected');
});

test('playbackUrl round-trips: saved by admin, masked GET, exposed to members', async () => {
  const playback = 'http://63.186.175.123:8888/live/index.m3u8';
  const put = await req('/api/live-sessions/settings/facebook', {
    method: 'PUT',
    headers: adminAuth(),
    body: { serverUrl: 'rtmp://63.186.175.123:1935/live', streamKey: '', playbackUrl: playback },
  });
  assert.equal(put.status, 200);

  const get = await req('/api/live-sessions/settings/facebook', { headers: adminAuth() });
  assert.equal(get.body.data.playbackUrl, playback);

  process.env.LIVE_BROADCAST_ENABLED = 'true';
  state.current = {
    id: 's1', preacherId: 'preacher-1', title: 'Sermon', status: 'LIVE',
    facebookVideoUrl: null, startedAt: 'x', endedAt: null,
    preacher: { id: 'preacher-1', name: 'Rev. Test', position: null },
  };
  const member = await req('/api/live-sessions/current', { headers: DEVICE });
  assert.equal(member.body.data.playbackUrl, playback, 'member response must carry playbackUrl');
  assert.ok(!member.text.includes('rtmpStreamKey') && !member.text.includes('rtmpServerUrl'));
});

test('PUT settings rejects a non-http playbackUrl without echoing the key', async () => {
  const { status, text } = await req('/api/live-sessions/settings/facebook', {
    method: 'PUT',
    headers: adminAuth(),
    body: { serverUrl: 'rtmp://x:1935/live', streamKey: SECRET_KEY, playbackUrl: 'javascript:alert(1)' },
  });
  assert.equal(status, 400);
  assert.ok(!text.includes(SECRET_KEY), 'key echoed in error message');
});

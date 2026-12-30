// Stream-settings security tests: admin-only, encrypted at rest, masked
// read, env fallbacks (in-app watching with zero config), the dormant
// Facebook relay, and the key never appearing in member responses or
// error bodies. Run: node --test src/modules/live-sessions/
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
    deleteMany: async (args) => {
      let count = 0;
      for (const key of [args.where.key]) {
        if (state.settings.delete(key)) count += 1;
      }
      return { count };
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
  delete process.env.INGEST_SERVER_URL;
  delete process.env.INGEST_STREAM_KEY;
  delete process.env.DEFAULT_PLAYBACK_URL;
});
afterEach(() => {
  delete process.env.LIVE_BROADCAST_ENABLED;
  delete process.env.INGEST_SERVER_URL;
  delete process.env.INGEST_STREAM_KEY;
  delete process.env.DEFAULT_PLAYBACK_URL;
});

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
  return req('/api/live-sessions/settings/streaming', {
    method: 'PUT',
    headers: adminAuth(),
    body: {
      ingestServerUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
      ingestStreamKey: SECRET_KEY,
    },
  });
}

test('PUT settings rejects callers without an admin token', async () => {
  const { status } = await req('/api/live-sessions/settings/streaming', {
    method: 'PUT',
    body: { ingestServerUrl: 'rtmps://x/rtmp/', ingestStreamKey: SECRET_KEY },
  });
  assert.equal(status, 401);
});

test('PUT settings rejects a bad admin token', async () => {
  const { status } = await req('/api/live-sessions/settings/streaming', {
    method: 'PUT',
    headers: { Authorization: 'Bearer nope' },
    body: { ingestServerUrl: 'rtmps://x/rtmp/', ingestStreamKey: SECRET_KEY },
  });
  assert.equal(status, 401);
});

test('PUT settings encrypts the key at rest and masks it in the response', async () => {
  const { status, text } = await configureSettings();
  assert.equal(status, 200);

  const stored = state.settings.get('ingest_stream_key');
  assert.ok(stored, 'key row was written');
  assert.ok(!stored.includes(SECRET_KEY), 'plaintext key stored in DB!');
  assert.ok(!stored.includes('EAABsb'), 'plaintext prefix stored in DB!');
  assert.match(stored, /^[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/, 'iv.tag.ciphertext format');

  assert.ok(!text.includes(SECRET_KEY), 'full key leaked in PUT response');
  assert.ok(text.includes(SECRET_KEY.slice(-4)), 'last 4 chars expected in mask');
  assert.ok(text.includes('••••'), 'masked form expected');
});

test('PUT settings rejects a non-RTMP ingest URL without echoing the key', async () => {
  const { status, text } = await req('/api/live-sessions/settings/streaming', {
    method: 'PUT',
    headers: adminAuth(),
    body: { ingestServerUrl: 'https://not-rtmp.example', ingestStreamKey: SECRET_KEY },
  });
  assert.equal(status, 400);
  assert.ok(!text.includes(SECRET_KEY), 'key echoed in error message');
});

test('GET settings returns the key masked, never in full', async () => {
  await configureSettings();
  const { status, text } = await req('/api/live-sessions/settings/streaming', {
    headers: adminAuth(),
  });
  assert.equal(status, 200);
  assert.ok(!text.includes(SECRET_KEY), 'full key in GET response');
  assert.ok(text.includes(SECRET_KEY.slice(-4)), 'last 4 chars expected in mask');
  assert.ok(text.includes('rtmps://live-api-s.facebook.com'), 'ingest url should be readable');
  assert.equal(JSON.parse(text).data.ingestSource, 'settings');
});

test('GET settings rejects callers without an admin token', async () => {
  const { status } = await req('/api/live-sessions/settings/streaming');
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

test('PUT settings accepts an empty stream key (local media server, no secret)', async () => {
  const { status, text } = await req('/api/live-sessions/settings/streaming', {
    method: 'PUT',
    headers: adminAuth(),
    body: { ingestServerUrl: 'rtmp://63.186.175.123:1935/live', ingestStreamKey: '' },
  });
  assert.equal(status, 200);
  assert.ok(text.includes('"ingestStreamKeyMasked":""'), 'empty mask expected');
});

test('playbackUrl round-trips: saved by admin, masked GET, exposed to members', async () => {
  const playback = 'http://63.186.175.123:8888/live/index.m3u8';
  const put = await req('/api/live-sessions/settings/streaming', {
    method: 'PUT',
    headers: adminAuth(),
    body: {
      ingestServerUrl: 'rtmp://63.186.175.123:1935/live',
      ingestStreamKey: '',
      playbackUrl: playback,
    },
  });
  assert.equal(put.status, 200);

  const get = await req('/api/live-sessions/settings/streaming', { headers: adminAuth() });
  assert.equal(get.body.data.playbackUrl, playback);
  assert.equal(get.body.data.playbackSource, 'settings');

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
  const { status, text } = await req('/api/live-sessions/settings/streaming', {
    method: 'PUT',
    headers: adminAuth(),
    body: {
      ingestServerUrl: 'rtmp://x:1935/live',
      ingestStreamKey: SECRET_KEY,
      playbackUrl: 'javascript:alert(1)',
    },
  });
  assert.equal(status, 400);
  assert.ok(!text.includes(SECRET_KEY), 'key echoed in error message');
});

// ---- env fallbacks: in-app watching works with ZERO saved settings ----

test('start falls back to INGEST_SERVER_URL env when no settings rows exist', async () => {
  process.env.INGEST_SERVER_URL = 'rtmp://63.186.175.123:1935/live';
  process.env.INGEST_STREAM_KEY = '';
  process.env.LIVE_BROADCAST_ENABLED = 'true';
  const { status, body } = await req('/api/live-sessions', {
    method: 'POST',
    headers: DEVICE,
    body: { title: 'Sermon' },
  });
  assert.equal(status, 201);
  assert.equal(body.data.rtmpServerUrl, 'rtmp://63.186.175.123:1935/live');
  assert.equal(body.data.rtmpStreamKey, '');
});

test('members get DEFAULT_PLAYBACK_URL env with zero settings rows', async () => {
  process.env.DEFAULT_PLAYBACK_URL = 'http://63.186.175.123:8888/live/index.m3u8';
  state.current = {
    id: 's1', preacherId: 'preacher-1', title: 'Sermon', status: 'LIVE',
    facebookVideoUrl: null, startedAt: 'x', endedAt: null,
    preacher: { id: 'preacher-1', name: 'Rev. Test', position: null },
  };
  const { status, body } = await req('/api/live-sessions/current', { headers: DEVICE });
  assert.equal(status, 200);
  assert.equal(body.data.playbackUrl, 'http://63.186.175.123:8888/live/index.m3u8');
});

test('GET settings reports env as the source when nothing is saved', async () => {
  process.env.INGEST_SERVER_URL = 'rtmp://63.186.175.123:1935/live';
  process.env.DEFAULT_PLAYBACK_URL = 'http://63.186.175.123:8888/live/index.m3u8';
  const { status, body } = await req('/api/live-sessions/settings/streaming', {
    headers: adminAuth(),
  });
  assert.equal(status, 200);
  assert.equal(body.data.ingestSource, 'env');
  assert.equal(body.data.playbackSource, 'env');
  assert.equal(body.data.ingestServerUrl, 'rtmp://63.186.175.123:1935/live');
});

test('clearing the saved rows (empty strings) falls back to env again', async () => {
  process.env.INGEST_SERVER_URL = 'rtmp://env-default:1935/live';
  const put = await req('/api/live-sessions/settings/streaming', {
    method: 'PUT',
    headers: adminAuth(),
    body: { ingestServerUrl: 'rtmp://custom:1935/live', ingestStreamKey: 'k1' },
  });
  assert.equal(put.status, 200);
  assert.equal(put.body.data.ingestSource, 'settings');

  const clear = await req('/api/live-sessions/settings/streaming', {
    method: 'PUT',
    headers: adminAuth(),
    body: { ingestServerUrl: '', ingestStreamKey: '' },
  });
  assert.equal(clear.status, 200);
  assert.equal(clear.body.data.ingestSource, 'env');
  assert.equal(clear.body.data.ingestServerUrl, 'rtmp://env-default:1935/live');
  assert.ok(!state.settings.has('ingest_server_url'), 'row should be cleared');
  assert.ok(!state.settings.has('ingest_stream_key'), 'key row should be cleared');
});

// ---- Facebook relay settings (dormant until configured) ----

test('relay GET is disabled by default and rejects non-admin callers', async () => {
  const anon = await req('/api/live-sessions/settings/relay');
  assert.equal(anon.status, 401);

  const { status, body } = await req('/api/live-sessions/settings/relay', {
    headers: adminAuth(),
  });
  assert.equal(status, 200);
  assert.equal(body.data.enabled, false);
  assert.equal(body.data.relayUrl, null);
});

test('relay PUT stores an encrypted key and masks it on GET', async () => {
  const put = await req('/api/live-sessions/settings/relay', {
    method: 'PUT',
    headers: adminAuth(),
    body: {
      relayUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
      relayStreamKey: SECRET_KEY,
    },
  });
  assert.equal(put.status, 200);
  assert.equal(put.body.data.enabled, true);
  assert.ok(!put.text.includes(SECRET_KEY), 'full relay key leaked');

  const stored = state.settings.get('facebook_relay_stream_key');
  assert.ok(stored && !stored.includes(SECRET_KEY), 'relay key must be encrypted at rest');

  const get = await req('/api/live-sessions/settings/relay', { headers: adminAuth() });
  assert.ok(!get.text.includes(SECRET_KEY), 'full relay key in GET');
  assert.ok(get.text.includes(SECRET_KEY.slice(-4)), 'masked relay key expected');
  assert.equal(get.body.data.relayUrl, 'rtmps://live-api-s.facebook.com:443/rtmp/');
  assert.equal(get.body.data.enabled, true);
});

test('relay PUT with an empty URL disables the relay and clears the rows', async () => {
  await req('/api/live-sessions/settings/relay', {
    method: 'PUT',
    headers: adminAuth(),
    body: { relayUrl: 'rtmps://x/rtmp/', relayStreamKey: SECRET_KEY },
  });
  const clear = await req('/api/live-sessions/settings/relay', {
    method: 'PUT',
    headers: adminAuth(),
    body: { relayUrl: '', relayStreamKey: '' },
  });
  assert.equal(clear.status, 200);
  assert.equal(clear.body.data.enabled, false);
  assert.ok(!state.settings.has('facebook_relay_url'));
  assert.ok(!state.settings.has('facebook_relay_stream_key'));
});

test('relay PUT rejects a non-RTMP URL without echoing the key', async () => {
  const { status, text } = await req('/api/live-sessions/settings/relay', {
    method: 'PUT',
    headers: adminAuth(),
    body: { relayUrl: 'https://not-rtmp.example', relayStreamKey: SECRET_KEY },
  });
  assert.equal(status, 400);
  assert.ok(!text.includes(SECRET_KEY), 'key echoed in error message');
});

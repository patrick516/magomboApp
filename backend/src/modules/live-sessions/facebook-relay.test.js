// Facebook relay tests: dormant with no settings, spawns ffmpeg with the
// right source/target when configured, and stops cleanly. Uses a fake
// ffmpeg on PATH so no real media tooling is needed.
// Run: node --test src/modules/live-sessions/
process.env.JWT_SECRET = 'test-secret';
delete process.env.RELAY_SOURCE_URL;
process.env.RELAY_RETRY_MS = '40';

const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const state = { settings: new Map() };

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
      if (state.settings.delete(args.where.key)) count += 1;
      return { count };
    },
    findUnique: async (args) =>
      state.settings.has(args.where.key)
        ? { key: args.where.key, value: state.settings.get(args.where.key) }
        : null,
  },
};

const prismaPath = require.resolve('../../lib/prisma');
require.cache[prismaPath] = {
  id: prismaPath, filename: prismaPath, loaded: true, exports: prismaStub,
};

const relay = require('./facebook-relay');
const streamSettings = require('./stream-settings.service');

const realPath = process.env.PATH;
let tmpDir;
let argsFile;

before(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-fake-ffmpeg-'));
  argsFile = path.join(tmpDir, 'args.txt');
  const fakeFfmpeg = path.join(tmpDir, 'ffmpeg');
  fs.writeFileSync(
    fakeFfmpeg,
    '#!/bin/sh\nprintf \'%s\\n\' "$@" > "$FAKE_FFMPEG_ARGS"\nexec sleep 300\n',
    { mode: 0o755 },
  );
  process.env.PATH = `${tmpDir}${path.delimiter}${realPath}`;
  process.env.FAKE_FFMPEG_ARGS = argsFile;
});
after(() => {
  process.env.PATH = realPath;
  delete process.env.FAKE_FFMPEG_ARGS;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
beforeEach(() => {
  state.settings = new Map();
  relay.stopRelay();
  delete process.env.INGEST_SERVER_URL;
  try { fs.unlinkSync(argsFile); } catch (_) { /* not written yet */ }
});
afterEach(() => {
  relay.stopRelay();
  delete process.env.INGEST_SERVER_URL;
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('no relay settings -> dormant: no ffmpeg, no throw', async () => {
  const started = await relay.maybeStartRelay('s1');
  assert.equal(started, false, 'relay must stay off with no settings');
  assert.equal(relay.isRelayActive('s1'), false);
  await wait(60);
  assert.ok(!fs.existsSync(argsFile), 'ffmpeg must not be spawned');
});

test('configured relay -> ffmpeg starts with local source and joined target', async () => {
  await streamSettings.updateRelaySettings({
    relayUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    relayStreamKey: 'FB-SECRET-KEY',
  });
  process.env.INGEST_SERVER_URL = 'rtmp://63.186.175.123:1935/live';

  const started = await relay.maybeStartRelay('s2');
  assert.equal(started, true);
  await wait(150);

  assert.ok(fs.existsSync(argsFile), 'fake ffmpeg should have run');
  const args = fs.readFileSync(argsFile, 'utf8').split('\n').filter(Boolean);
  const i = args.indexOf('-i');
  assert.ok(i >= 0, `no -i in args: ${args.join(' ')}`);
  assert.equal(args[i + 1], 'rtmp://127.0.0.1:1935/live', 'source must be our local media server');
  assert.equal(args.at(-1), 'rtmps://live-api-s.facebook.com:443/rtmp/FB-SECRET-KEY');
  assert.ok(args.includes('flv'));
  assert.equal(relay.isRelayActive('s2'), true);
});

test('stopRelay kills the ffmpeg process for that session', async () => {
  await streamSettings.updateRelaySettings({
    relayUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    relayStreamKey: 'FB-SECRET-KEY',
  });
  await relay.maybeStartRelay('s3');
  await wait(120);
  assert.equal(relay.isRelayActive('s3'), true);

  relay.stopRelay('s3');
  assert.equal(relay.isRelayActive('s3'), false);
  // a stale exit event must not resurrect a retry loop
  await wait(80);
  assert.equal(relay.isRelayActive('s3'), false);
});

test('stopRelay ignores a different session id (does not kill the active relay)', async () => {
  await streamSettings.updateRelaySettings({
    relayUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    relayStreamKey: 'FB-SECRET-KEY',
  });
  await relay.maybeStartRelay('s4');
  await wait(120);
  relay.stopRelay('some-other-session');
  assert.equal(relay.isRelayActive('s4'), true, 'active relay must survive');
});

test('starting a new session replaces the previous relay', async () => {
  await streamSettings.updateRelaySettings({
    relayUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    relayStreamKey: 'FB-SECRET-KEY',
  });
  await relay.maybeStartRelay('s5');
  await wait(80);
  await relay.maybeStartRelay('s6');
  assert.equal(relay.isRelayActive('s5'), false);
  assert.equal(relay.isRelayActive('s6'), true);
});

test('missing ffmpeg never crashes: retry stays armed until stopped', async () => {
  await streamSettings.updateRelaySettings({
    relayUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    relayStreamKey: 'FB-SECRET-KEY',
  });
  process.env.PATH = path.join(tmpDir, 'empty-does-not-exist');
  try {
    const started = await relay.maybeStartRelay('s7');
    assert.equal(started, true);
    await wait(120); // ENOENT fires, retry timer arms
    assert.equal(relay.isRelayActive('s7'), true, 'retry loop must stay armed');
  } finally {
    process.env.PATH = `${tmpDir}${path.delimiter}${realPath}`;
    relay.stopRelay();
  }
});

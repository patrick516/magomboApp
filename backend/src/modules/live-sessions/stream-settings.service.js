const crypto = require("crypto");
const prisma = require("../../lib/prisma");

// Ingest settings: where the pastor's phone pushes the stream (our own
// MediaMTX by default). In-app watching NEVER depends on Facebook — when
// no row is saved the server falls back to INGEST_SERVER_URL /
// INGEST_STREAM_KEY env defaults, so a fresh install works out of the box.
const INGEST_URL_KEY = "ingest_server_url";
const INGEST_KEY_KEY = "ingest_stream_key";
// Older installs stored the ingest target under facebook_* keys; still
// read as a fallback so an upgrade keeps working without migration.
const LEGACY_URL_KEY = "facebook_server_url";
const LEGACY_KEY_KEY = "facebook_stream_key";
// Public HLS address members pull — not a secret, stored in plain text.
const PLAYBACK_URL_KEY = "playback_url";
// Dormant Facebook relay: server-side ffmpeg copies the live stream to
// the church's Facebook Page. Empty/absent => relay off. Members watching
// inside the app never depend on these.
const RELAY_URL_KEY = "facebook_relay_url";
const RELAY_KEY_KEY = "facebook_relay_stream_key";

function encryptionKey() {
  const secret =
    process.env.STREAM_SETTINGS_ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("No encryption secret configured");
  }
  return crypto.scryptSync(secret, "magombo-stream-settings", 32);
}

function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    ciphertext.toString("base64"),
  ].join(".");
}

function decrypt(payload) {
  const [ivB64, tagB64, dataB64] = payload.split(".");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(ivB64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

// A corrupt/rotated row must never take the whole live flow down.
function decryptSafe(payload) {
  if (!payload) return null;
  try {
    return decrypt(payload);
  } catch {
    return null;
  }
}

async function upsertSetting(key, value) {
  await prisma.setting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}

async function clearSetting(key) {
  await prisma.setting.deleteMany({ where: { key } });
}

// Admin writes the ingest + playback values; the key is encrypted before
// it touches the DB. Field semantics: undefined = leave unchanged,
// "" = clear the row (server env default takes over again). An empty
// stream key is valid (local media server without a secret).
// Always returns the fully resolved view (row or env) for the portal.
async function updateStreamSettings({ ingestServerUrl, ingestStreamKey, playbackUrl }) {
  if (ingestServerUrl !== undefined) {
    const url = (ingestServerUrl || "").trim();
    if (url) {
      await upsertSetting(INGEST_URL_KEY, url);
      if (ingestStreamKey !== undefined) {
        await upsertSetting(INGEST_KEY_KEY, encrypt((ingestStreamKey || "").trim()));
      }
    } else {
      await clearSetting(INGEST_URL_KEY);
      await clearSetting(INGEST_KEY_KEY);
    }
  }
  if (playbackUrl !== undefined) {
    await upsertSetting(PLAYBACK_URL_KEY, (playbackUrl || "").trim());
  }
  return getStreamSettingsMasked();
}

// Full resolution order for the ingest target:
//   saved row -> legacy facebook_* row -> INGEST_SERVER_URL env -> none.
async function resolveIngest() {
  const [urlRow, keyRow, legacyUrlRow, legacyKeyRow] = await Promise.all([
    prisma.setting.findUnique({ where: { key: INGEST_URL_KEY } }),
    prisma.setting.findUnique({ where: { key: INGEST_KEY_KEY } }),
    prisma.setting.findUnique({ where: { key: LEGACY_URL_KEY } }),
    prisma.setting.findUnique({ where: { key: LEGACY_KEY_KEY } }),
  ]);
  if (urlRow?.value) {
    return { serverUrl: urlRow.value, streamKey: decryptSafe(keyRow?.value) ?? "", source: "settings" };
  }
  if (legacyUrlRow?.value) {
    return {
      serverUrl: legacyUrlRow.value,
      streamKey: decryptSafe(legacyKeyRow?.value) ?? "",
      source: "legacy",
    };
  }
  if (process.env.INGEST_SERVER_URL) {
    return {
      serverUrl: process.env.INGEST_SERVER_URL,
      streamKey: process.env.INGEST_STREAM_KEY || "",
      source: "env",
    };
  }
  return { serverUrl: null, streamKey: null, source: "none" };
}

// Public playback address for member-facing session responses:
// saved row -> DEFAULT_PLAYBACK_URL env -> null.
async function resolvePlayback() {
  const row = await prisma.setting.findUnique({ where: { key: PLAYBACK_URL_KEY } });
  if (row && row.value) return { url: row.value, source: "settings" };
  if (process.env.DEFAULT_PLAYBACK_URL) {
    return { url: process.env.DEFAULT_PLAYBACK_URL, source: "env" };
  }
  return { url: null, source: "none" };
}

async function getPlaybackUrl() {
  return (await resolvePlayback()).url;
}

// Ingest URL only (no key) — used server-side to decide whether the
// stream lands on our own media server.
async function getIngestServerUrl() {
  return (await resolveIngest()).serverUrl;
}

// Called from startLiveSession, whose response goes solely to the
// pastor/admin who started that session. Never used in any other path.
async function getIngestSettings() {
  const ingest = await resolveIngest();
  if (!ingest.serverUrl) return null;
  return { serverUrl: ingest.serverUrl, streamKey: ingest.streamKey ?? "" };
}

// Admin read: key comes back masked, never decrypted to the client.
// Also reports where each value comes from so the portal can show
// "using server default" when only env vars are set.
async function getStreamSettingsMasked() {
  const [ingest, playback] = await Promise.all([
    resolveIngest(),
    resolvePlayback(),
  ]);
  const keyPlain = ingest.streamKey ?? "";
  return {
    ingestServerUrl: ingest.serverUrl,
    ingestSource: ingest.source,
    ingestStreamKeyMasked: ingest.serverUrl ? maskStreamKey(keyPlain) : null,
    playbackUrl: playback.url,
    playbackSource: playback.source,
  };
}

// ---- Facebook relay (dormant until configured) ----

// Undefined = leave unchanged, "" relayUrl = relay off (both rows
// cleared). The stream key is encrypted at rest like the ingest key.
// Always returns the resolved masked view.
async function updateRelaySettings({ relayUrl, relayStreamKey }) {
  if (relayUrl !== undefined) {
    const url = (relayUrl || "").trim();
    if (url) {
      await upsertSetting(RELAY_URL_KEY, url);
      if (relayStreamKey !== undefined) {
        await upsertSetting(RELAY_KEY_KEY, encrypt((relayStreamKey || "").trim()));
      }
    } else {
      await clearSetting(RELAY_URL_KEY);
      await clearSetting(RELAY_KEY_KEY);
    }
  }
  return getRelaySettingsMasked();
}

async function getRelaySettingsMasked() {
  const [urlRow, keyRow] = await Promise.all([
    prisma.setting.findUnique({ where: { key: RELAY_URL_KEY } }),
    prisma.setting.findUnique({ where: { key: RELAY_KEY_KEY } }),
  ]);
  if (!urlRow?.value) {
    return { relayUrl: null, relayStreamKeyMasked: null, enabled: false };
  }
  return {
    relayUrl: urlRow.value,
    relayStreamKeyMasked: maskKey(keyRow?.value),
    enabled: true,
  };
}

// Decrypted relay target — ONLY for the server-side relay module.
// Never part of any HTTP response.
async function getRelaySettings() {
  const [urlRow, keyRow] = await Promise.all([
    prisma.setting.findUnique({ where: { key: RELAY_URL_KEY } }),
    prisma.setting.findUnique({ where: { key: RELAY_KEY_KEY } }),
  ]);
  if (!urlRow?.value) return null;
  return { relayUrl: urlRow.value, relayStreamKey: decryptSafe(keyRow?.value) ?? "" };
}

// Masked display form: dots plus the last 4 chars.
function maskKey(encryptedValue) {
  if (!encryptedValue) return null;
  const plain = decryptSafe(encryptedValue);
  if (plain == null) return "••••";
  return maskStreamKey(plain);
}

function maskStreamKey(key) {
  if (!key) return "";
  if (key.length <= 4) return "••••";
  return `${"•".repeat(Math.min(key.length - 4, 12))}${key.slice(-4)}`;
}

module.exports = {
  updateStreamSettings,
  getStreamSettingsMasked,
  getIngestSettings,
  getIngestServerUrl,
  getPlaybackUrl,
  updateRelaySettings,
  getRelaySettingsMasked,
  getRelaySettings,
  maskStreamKey,
};

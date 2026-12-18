const crypto = require("crypto");
const prisma = require("../../lib/prisma");

// Settings rows. The stream key is NEVER stored in plaintext: AES-256-GCM
// with a key derived from STREAM_SETTINGS_ENCRYPTION_KEY (falls back to
// JWT_SECRET so it works out of the box; set the dedicated var in prod).
const SERVER_URL_KEY = "facebook_server_url";
const STREAM_KEY_KEY = "facebook_stream_key";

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

// Admin writes both values; the key is encrypted before it touches the DB.
async function updateFacebookSettings({ serverUrl, streamKey }) {
  await prisma.setting.upsert({
    where: { key: SERVER_URL_KEY },
    update: { value: serverUrl },
    create: { key: SERVER_URL_KEY, value: serverUrl },
  });
  await prisma.setting.upsert({
    where: { key: STREAM_KEY_KEY },
    update: { value: encrypt(streamKey) },
    create: { key: STREAM_KEY_KEY, value: encrypt(streamKey) },
  });
  return { serverUrl, streamKeyMasked: maskStreamKey(streamKey) };
}

// Admin read: key comes back masked, never decrypted to the client.
async function getFacebookSettingsMasked() {
  const [urlRow, keyRow] = await Promise.all([
    prisma.setting.findUnique({ where: { key: SERVER_URL_KEY } }),
    prisma.setting.findUnique({ where: { key: STREAM_KEY_KEY } }),
  ]);
  if (!urlRow && !keyRow) return null;
  return {
    serverUrl: urlRow?.value ?? null,
    streamKeyMasked: keyRow ? maskKey(keyRow.value) : null,
  };
}

// Called ONLY from startLiveSession, whose response goes solely to the
// pastor/admin who started that session. Never used in any other path.
async function getFacebookSettingsForStarter() {
  const [urlRow, keyRow] = await Promise.all([
    prisma.setting.findUnique({ where: { key: SERVER_URL_KEY } }),
    prisma.setting.findUnique({ where: { key: STREAM_KEY_KEY } }),
  ]);
  if (!urlRow || !keyRow) return null;
  return { serverUrl: urlRow.value, streamKey: decrypt(keyRow.value) };
}

// Masked display form: dots plus the last 4 chars.
function maskKey(encryptedValue) {
  let plain;
  try {
    plain = decrypt(encryptedValue);
  } catch {
    return "••••";
  }
  return maskStreamKey(plain);
}

function maskStreamKey(key) {
  if (key.length <= 4) return "••••";
  return `${"•".repeat(Math.min(key.length - 4, 12))}${key.slice(-4)}`;
}

module.exports = {
  updateFacebookSettings,
  getFacebookSettingsMasked,
  getFacebookSettingsForStarter,
  maskStreamKey,
};

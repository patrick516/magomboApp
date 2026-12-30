// Server-side Facebook relay (optional, dormant until configured).
//
// When the admin saves relay settings, ffmpeg copies the live stream from
// our media server to the church's Facebook Page — starting the moment a
// session goes live and retrying until the pastor's phone actually starts
// pushing. When the settings are empty nothing runs at all: in-app
// watching is completely independent of this module.
const { spawn } = require("child_process");
const streamSettings = require("./stream-settings.service");

const RETRY_MS = Number(process.env.RELAY_RETRY_MS || 5000);

let child = null;
let retryTimer = null;
let activeSessionId = null;
let target = null;
let source = null;
let stopping = false;
let ffmpegMissingLogged = false;

// rtmp://host:1935/live  ->  rtmp://127.0.0.1:1935/live (read locally).
// Non-RTMP targets (direct-to-Facebook ingest) keep the local default.
function localSourceFor(ingestUrl) {
  try {
    const u = new URL(ingestUrl);
    if (u.protocol !== "rtmp:") return "rtmp://127.0.0.1:1935/live";
    const path = u.pathname.replace(/^\/+/, "").replace(/\/+$/, "");
    return `rtmp://127.0.0.1:${u.port || "1935"}/${path || "live"}`;
  } catch {
    return "rtmp://127.0.0.1:1935/live";
  }
}

// Same join rule the mobile app uses for the ingest URL.
function joinTarget(url, key) {
  const base = (url || "").trim();
  if (!key) return base;
  return base.endsWith("/") ? `${base}${key}` : `${base}/${key}`;
}

function launch() {
  if (stopping || !activeSessionId || !target) return;
  const args = [
    "-hide_banner",
    "-loglevel",
    "warning",
    "-i",
    source,
    "-c",
    "copy",
    "-f",
    "flv",
    target,
  ];
  let proc;
  try {
    proc = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
  } catch (_) {
    scheduleRetry();
    return;
  }
  child = proc;
  proc.stderr.on("data", (chunk) => {
    console.error(`[facebook-relay] ${String(chunk).trim()}`);
  });
  proc.on("error", (err) => {
    if (child !== proc) return; // superseded or already stopped
    child = null;
    if (err.code === "ENOENT" && !ffmpegMissingLogged) {
      ffmpegMissingLogged = true;
      console.error(
        "[facebook-relay] ffmpeg is not installed — install it (apt install ffmpeg) to enable the Facebook relay.",
      );
    }
    scheduleRetry();
  });
  proc.on("exit", () => {
    if (child !== proc) return; // superseded or already stopped
    child = null;
    scheduleRetry();
  });
}

function scheduleRetry() {
  if (stopping || !activeSessionId || retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    launch();
  }, RETRY_MS);
  if (retryTimer.unref) retryTimer.unref();
}

// Starts (or re-targets) the relay for a session. Fire-and-forget from
// startLiveSession: never throws, never delays the session.
// Returns true when relay settings are configured (attempt started).
async function maybeStartRelay(sessionId) {
  try {
    const settings = await streamSettings.getRelaySettings();
    if (!settings || !settings.relayUrl) return false; // dormant
    if (activeSessionId === sessionId && (child || retryTimer)) return true;
    stopRelay(); // a previous session's relay, if any
    activeSessionId = sessionId;
    stopping = false;
    target = joinTarget(settings.relayUrl, settings.relayStreamKey);
    const ingestUrl = (await streamSettings.getIngestServerUrl()) || "";
    source = process.env.RELAY_SOURCE_URL || localSourceFor(ingestUrl);
    console.log(`[facebook-relay] starting for live session ${sessionId}`);
    launch();
    return true;
  } catch (err) {
    console.error(`[facebook-relay] could not start: ${err.message}`);
    return false;
  }
}

// Stops the relay for a session (or everything when no id is given).
// Called from endLiveSession and whenever a session is force-ended.
function stopRelay(sessionId) {
  if (sessionId && activeSessionId && sessionId !== activeSessionId) return;
  stopping = true;
  activeSessionId = null;
  target = null;
  source = null;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (child) {
    const proc = child;
    child = null;
    try {
      proc.kill("SIGKILL");
    } catch (_) {
      // already gone
    }
  }
}

function isRelayActive(sessionId) {
  if (sessionId && activeSessionId !== sessionId) return false;
  return child != null || retryTimer != null;
}

// Test seam: lets unit tests inspect the composed target without ffmpeg.
function _state() {
  return { child, retryTimer, activeSessionId, target, source, stopping };
}

module.exports = { maybeStartRelay, stopRelay, isRelayActive, joinTarget, _state };

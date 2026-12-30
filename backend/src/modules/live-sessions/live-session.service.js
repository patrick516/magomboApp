const prisma = require("../../lib/prisma");
const streamSettingsService = require("./stream-settings.service");

// Fields safe for ANY caller to see. Explicit on every read/write so a
// future secret column can never ride along by default.
const SAFE_SELECT = {
  id: true,
  preacherId: true,
  title: true,
  status: true,
  facebookVideoUrl: true,
  startedAt: true,
  endedAt: true,
  preacher: { select: { id: true, name: true, position: true } },
};

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function startLiveSession({ preacherId, title, facebookVideoUrl = null }) {
  // End any stale session for this preacher first, so a crashed/forgotten
  // app can't leave a phantom "LIVE" session blocking new ones forever.
  await prisma.liveSession.updateMany({
    where: { preacherId, status: "LIVE" },
    data: { status: "ENDED", endedAt: new Date() },
  });

  // Session row itself never carries ingest credentials — only the
  // pastor-pasted public watch link (safe for members).
  const session = await prisma.liveSession.create({
    data: {
      preacherId,
      title,
      status: "LIVE",
      facebookVideoUrl,
    },
    select: SAFE_SELECT,
  });

  // Stage 2 (LIVE_BROADCAST_ENABLED=true): hand the RTMPS ingest
  // credentials ONLY to the caller — the pastor/admin who just started
  // this session. They are never stored on the session row, never in
  // SAFE_SELECT, and therefore never reachable from /current.
  // playbackUrl is public (the member-facing HLS address), so it rides
  // on every response.
  const playbackUrl = await streamSettingsService.getPlaybackUrl();
  const withPlayback = { ...session, playbackUrl };
  if (process.env.LIVE_BROADCAST_ENABLED === "true") {
    const settings = await streamSettingsService.getFacebookSettingsForStarter();
    if (settings) {
      return {
        ...withPlayback,
        rtmpServerUrl: settings.serverUrl,
        rtmpStreamKey: settings.streamKey,
      };
    }
  }
  return withPlayback;
}

// preacherId set  -> a pastor may only end their own session.
// preacherId unset -> admin JWT, may end anyone's session.
// discardRecording -> also delete this session's recording segments from
// the media server (best-effort: the session always ends; the response
// carries recordingDiscarded with how many segments were removed).
async function endLiveSession(id, { preacherId, discardRecording = false } = {}) {
  const session = await prisma.liveSession.findUnique({ where: { id } });
  if (!session) throw httpError(404, "Live session not found");
  if (preacherId && session.preacherId !== preacherId) {
    throw httpError(403, "You can only end your own live session");
  }

  const ended = await prisma.liveSession.update({
    where: { id },
    data: { status: "ENDED", endedAt: new Date() },
    select: SAFE_SELECT,
  });

  if (!discardRecording) return ended;

  // The app shuts the RTMP publisher down BEFORE calling end, so the
  // segment is already closed. Window: segment start can be a few
  // seconds after session.startedAt (API call returns, then push starts);
  // a 10s back-offset and +1min forward cover it without catching the
  // previous session's segment.
  let deleted = 0;
  try {
    const fromMs = new Date(session.startedAt).getTime() - 10 * 1000;
    const toMs = Date.now() + 60 * 1000;
    if (!Number.isNaN(fromMs)) {
      deleted = await deleteSegmentsInWindow(fromMs, toMs);
    }
  } catch (_) {
    deleted = 0; // best-effort — never block ending the session
  }
  return { ...ended, recordingDiscarded: deleted };
}

// Polled by every member's phone every ~45 seconds. SAFE_SELECT above is
// the only thing ever serialized here — no stream-key-like field may be
// added to it (see live-session.routes.test.js).
async function getCurrentLiveSession() {
  const session = await prisma.liveSession.findFirst({
    where: { status: "LIVE" },
    select: SAFE_SELECT,
    orderBy: { startedAt: "desc" },
  });
  if (!session) return null;
  // Public HLS address for the in-app player — never a secret.
  const playbackUrl = await streamSettingsService.getPlaybackUrl();
  return { ...session, playbackUrl };
}

// Recordings are stored on disk by the media server (MediaMTX playback
// API on :9996). This asks it for the list server-side and rewrites the
// loopback URLs it returns (127.0.0.1) into the public address phones
// can reach. Playback server down -> empty list, never a 500.
const PLAYBACK_TIMEOUT_MS = 3000;
const SESSION_MATCH_WINDOW_MS = 15 * 60 * 1000; // nearest session ±15 min

// MediaMTX Control API (:9997 by default) — used to delete recording
// segments. Override with MEDIAMTX_API_URL when the API is exposed on a
// different address (e.g. docker port mapping).
const MEDIAMTX_CONTROL_URL = (process.env.MEDIAMTX_API_URL || "http://127.0.0.1:9997").replace(/\/+$/, "");

// Segment starts (RFC3339) from the playback list, optionally limited to
// a [fromMs, toMs] window. Throws 502 when the playback API is down —
// callers that must be best-effort (discard-on-end) catch it themselves.
async function listSegmentStarts({ fromMs, toMs } = {}) {
  let url = "http://127.0.0.1:9996/list?path=live";
  if (fromMs != null && toMs != null) {
    url += `&start=${encodeURIComponent(new Date(fromMs).toISOString())}&end=${encodeURIComponent(new Date(toMs).toISOString())}`;
  }
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(PLAYBACK_TIMEOUT_MS) });
  } catch (_) {
    throw httpError(502, "Could not reach the media server recording list (playback API).");
  }
  if (!res.ok) throw httpError(502, `Media server recording list failed (HTTP ${res.status}).`);
  const items = await res.json();
  if (!Array.isArray(items)) return [];
  return items.map((i) => i.start).filter((s) => typeof s === "string" && s);
}

// Deletes one segment file on the media server. Throws httpError with a
// deployable, secret-free message when the control API is unreachable or
// rejects the request.
async function deleteSegment(start) {
  let res;
  try {
    res = await fetch(
      `${MEDIAMTX_CONTROL_URL}/v3/recordings/segments/delete?path=live&start=${encodeURIComponent(start)}`,
      { method: "DELETE", signal: AbortSignal.timeout(PLAYBACK_TIMEOUT_MS) },
    );
  } catch (_) {
    throw httpError(
      502,
      "Could not reach the media server control API. Check that MediaMTX apiAddress is enabled (default :9997) and MEDIAMTX_API_URL matches.",
    );
  }
  if (res.ok) return true;
  if (res.status === 404) throw httpError(404, "Recording not found");
  let detail = "";
  try {
    const body = await res.json();
    detail = typeof body.error === "string" ? `: ${body.error}` : "";
  } catch (_) { /* non-JSON error body */ }
  throw httpError(502, `Media server rejected the delete request${detail}`);
}

// Best-effort windowed delete used by discard-on-end: returns how many
// segments were removed, swallowing every failure (the session must end).
async function deleteSegmentsInWindow(fromMs, toMs) {
  let starts;
  try {
    starts = await listSegmentStarts({ fromMs, toMs });
  } catch (_) {
    return 0;
  }
  let deleted = 0;
  for (const start of starts) {
    try {
      await deleteSegment(start);
      deleted += 1;
    } catch (_) {
      // keep going — partial deletes still help
    }
  }
  return deleted;
}

// Explicit cleanup used by the app's Past Services delete buttons.
// start -> delete that one segment; start omitted -> delete everything.
// Errors (502 control API down, 404 missing segment) propagate to the
// client with deployable, secret-free messages.
async function deleteRecordings({ start = null } = {}) {
  if (start) {
    await deleteSegment(start);
    return { deleted: 1 };
  }
  const starts = await listSegmentStarts(); // throws 502 when unreachable
  let deleted = 0;
  for (const s of starts) {
    await deleteSegment(s); // throws 502 on first failure — surface it
    deleted += 1;
  }
  return { deleted };
}

async function listRecordings() {
  const base = (process.env.MEDIA_PLAYBACK_PUBLIC_URL || "http://127.0.0.1:9996").replace(/\/+$/, "");
  let items = [];
  try {
    const res = await fetch(`http://127.0.0.1:9996/list?path=live`, {
      signal: AbortSignal.timeout(PLAYBACK_TIMEOUT_MS),
    });
    if (res.ok) items = await res.json();
  } catch (_) {
    return []; // playback server offline or unreachable
  }
  if (!Array.isArray(items) || items.length === 0) return [];

  // Titles/preachers come from the nearest ended live session, if any.
  let sessions = [];
  try {
    sessions = await prisma.liveSession.findMany({
      where: { status: "ENDED" },
      orderBy: { startedAt: "desc" },
      take: 30,
      select: {
        title: true,
        startedAt: true,
        preacher: { select: { name: true } },
      },
    });
  } catch (_) {
    sessions = [];
  }

  const recordings = items.map((item) => {
    const startMs = new Date(item.start).getTime();
    let best = null;
    let bestDiff = Infinity;
    for (const s of sessions) {
      const diff = Math.abs(new Date(s.startedAt).getTime() - startMs);
      if (diff <= SESSION_MATCH_WINDOW_MS && diff < bestDiff) {
        best = s;
        bestDiff = diff;
      }
    }
    // Rebuild the URL on the public base: MediaMTX returns loopback hosts.
    let videoUrl = "";
    try {
      const u = new URL(item.url);
      videoUrl = `${base}${u.pathname}${u.search}`;
    } catch (_) {
      videoUrl = "";
    }
    return {
      id: item.start,
      title: best?.title ?? null,
      preacherName: best?.preacher?.name ?? null,
      start: item.start,
      durationSeconds: typeof item.duration === "number" ? item.duration : 0,
      videoUrl,
    };
  });

  recordings.sort((a, b) => (a.start < b.start ? 1 : -1)); // newest first
  return recordings;
}

module.exports = { startLiveSession, endLiveSession, getCurrentLiveSession, listRecordings, deleteRecordings };

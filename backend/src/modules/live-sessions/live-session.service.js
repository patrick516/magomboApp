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
async function endLiveSession(id, { preacherId } = {}) {
  const session = await prisma.liveSession.findUnique({ where: { id } });
  if (!session) throw httpError(404, "Live session not found");
  if (preacherId && session.preacherId !== preacherId) {
    throw httpError(403, "You can only end your own live session");
  }

  return prisma.liveSession.update({
    where: { id },
    data: { status: "ENDED", endedAt: new Date() },
    select: SAFE_SELECT,
  });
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

module.exports = { startLiveSession, endLiveSession, getCurrentLiveSession };

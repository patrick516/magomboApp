const liveSessionService = require('./live-session.service');
const streamSettingsService = require('./stream-settings.service');

// Admin only (authenticateAdmin on the route). Validation messages must
// never echo a key back, even on a bad request.
//
// PUT /settings/streaming — where the phone pushes (ingest) + the public
// HLS address members watch. Empty ingestServerUrl/playbackUrl clear the
// row so the server env default (INGEST_SERVER_URL / DEFAULT_PLAYBACK_URL)
// takes over again — in-app watching works with zero configuration.
async function updateStreamingSettings(req, res, next) {
  try {
    const { ingestServerUrl, ingestStreamKey, playbackUrl } = req.body;
    if (ingestServerUrl != null && typeof ingestServerUrl !== 'string') {
      return res.status(400).json({ success: false, message: 'ingestServerUrl must be a string' });
    }
    if (ingestStreamKey != null && typeof ingestStreamKey !== 'string') {
      return res.status(400).json({ success: false, message: 'ingestStreamKey must be a string' });
    }
    if (playbackUrl != null && typeof playbackUrl !== 'string') {
      return res.status(400).json({ success: false, message: 'playbackUrl must be a string' });
    }
    const url = (ingestServerUrl || '').trim();
    if (url && !/^rtmps?:\/\//i.test(url)) {
      return res.status(400).json({ success: false, message: 'ingestServerUrl must start with rtmp:// or rtmps://' });
    }
    const playback = (playbackUrl || '').trim();
    if (playback && !/^https?:\/\//i.test(playback)) {
      return res.status(400).json({ success: false, message: 'playbackUrl must start with http:// or https://' });
    }
    const data = await streamSettingsService.updateStreamSettings({
      ingestServerUrl: ingestServerUrl === undefined ? undefined : url,
      ingestStreamKey:
        ingestStreamKey === undefined ? undefined : (ingestStreamKey || '').trim(),
      playbackUrl: playbackUrl === undefined ? undefined : playback || null,
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function getStreamingSettings(req, res, next) {
  try {
    const data = await streamSettingsService.getStreamSettingsMasked();
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

// PUT /settings/relay — dormant Facebook relay target. Empty relayUrl
// disables the relay; members watching inside the app are never affected.
async function updateRelaySettings(req, res, next) {
  try {
    const { relayUrl, relayStreamKey } = req.body;
    if (relayUrl != null && typeof relayUrl !== 'string') {
      return res.status(400).json({ success: false, message: 'relayUrl must be a string' });
    }
    if (relayStreamKey != null && typeof relayStreamKey !== 'string') {
      return res.status(400).json({ success: false, message: 'relayStreamKey must be a string' });
    }
    const url = (relayUrl || '').trim();
    if (url && !/^rtmps?:\/\//i.test(url)) {
      return res.status(400).json({ success: false, message: 'relayUrl must start with rtmp:// or rtmps://' });
    }
    const data = await streamSettingsService.updateRelaySettings({
      relayUrl: relayUrl === undefined ? undefined : url,
      relayStreamKey:
        relayStreamKey === undefined ? undefined : (relayStreamKey || '').trim(),
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function getRelaySettings(req, res, next) {
  try {
    const data = await streamSettingsService.getRelaySettingsMasked();
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function startLiveSession(req, res, next) {
  try {
    // Preacher identity comes from the auth middleware; admins (web
    // dashboard) pass preacherId in the body instead.
    const preacherId = req.preacher?.id ?? req.body.preacherId;
    const { title, facebookVideoUrl } = req.body;
    if (!preacherId || !title) {
      return res.status(400).json({ success: false, message: 'preacherId and title are required' });
    }
    if (facebookVideoUrl != null && typeof facebookVideoUrl !== 'string') {
      return res.status(400).json({ success: false, message: 'facebookVideoUrl must be a string' });
    }
    const session = await liveSessionService.startLiveSession({
      preacherId,
      title,
      facebookVideoUrl: facebookVideoUrl || null,
    });
    res.status(201).json({ success: true, data: session });
  } catch (err) { next(err); }
}

async function endLiveSession(req, res, next) {
  try {
    // Service throws 404/403 (see live-session.service.js) for missing
    // sessions or another preacher's session; admins pass no preacherId.
    // discardRecording=true also wipes this session's recording from the
    // media server (best-effort; response carries recordingDiscarded).
    const discardRecording = req.body?.discardRecording === true;
    const session = await liveSessionService.endLiveSession(req.params.id, {
      preacherId: req.preacher?.id,
      discardRecording,
    });
    res.json({ success: true, data: session });
  } catch (err) { next(err); }
}

// DELETE /recordings?start=<segmentStart>  -> delete one recording
// DELETE /recordings                        -> delete ALL recordings
// Pastor/admin only — this is permanent.
async function deleteRecordings(req, res, next) {
  try {
    const { start } = req.query;
    if (start != null && (typeof start !== 'string' || !start.trim())) {
      return res.status(400).json({ success: false, message: 'start must be a recording id' });
    }
    const data = await liveSessionService.deleteRecordings({ start: start?.trim() || null });
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function getCurrentLiveSession(req, res, next) {
  try {
    const session = await liveSessionService.getCurrentLiveSession();
    res.json({ success: true, data: session });
  } catch (err) { next(err); }
}

async function listRecordings(req, res, next) {
  try {
    const recordings = await liveSessionService.listRecordings();
    res.json({ success: true, data: recordings });
  } catch (err) { next(err); }
}

module.exports = {
  startLiveSession,
  endLiveSession,
  getCurrentLiveSession,
  listRecordings,
  deleteRecordings,
  updateStreamingSettings,
  getStreamingSettings,
  updateRelaySettings,
  getRelaySettings,
};

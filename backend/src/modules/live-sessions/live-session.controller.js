const liveSessionService = require('./live-session.service');
const streamSettingsService = require('./stream-settings.service');

// Admin only (authenticateAdmin on the route). Validation messages must
// never echo the stream key back, even on a bad request. streamKey may be
// empty (local media server without a secret); playbackUrl is the public
// HLS address members use to watch inside the app.
async function updateFacebookSettings(req, res, next) {
  try {
    const { serverUrl, streamKey, playbackUrl } = req.body;
    if (typeof serverUrl !== 'string' || !serverUrl.trim()) {
      return res.status(400).json({ success: false, message: 'serverUrl is required' });
    }
    if (streamKey != null && typeof streamKey !== 'string') {
      return res.status(400).json({ success: false, message: 'streamKey must be a string' });
    }
    if (playbackUrl != null && typeof playbackUrl !== 'string') {
      return res.status(400).json({ success: false, message: 'playbackUrl must be a string' });
    }
    if (!/^rtmps?:\/\//i.test(serverUrl.trim())) {
      return res.status(400).json({ success: false, message: 'serverUrl must start with rtmp:// or rtmps://' });
    }
    const playback = (playbackUrl || '').trim();
    if (playback && !/^https?:\/\//i.test(playback)) {
      return res.status(400).json({ success: false, message: 'playbackUrl must start with http:// or https://' });
    }
    const data = await streamSettingsService.updateFacebookSettings({
      serverUrl: serverUrl.trim(),
      streamKey: (streamKey || '').trim(),
      playbackUrl: playback || null,
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function getFacebookSettings(req, res, next) {
  try {
    const data = await streamSettingsService.getFacebookSettingsMasked();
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
  updateFacebookSettings,
  getFacebookSettings,
};

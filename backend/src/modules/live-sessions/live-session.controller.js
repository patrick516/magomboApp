const liveSessionService = require('./live-session.service');
const streamSettingsService = require('./stream-settings.service');

// Admin only (authenticateAdmin on the route). Validation messages must
// never echo the stream key back, even on a bad request.
async function updateFacebookSettings(req, res, next) {
  try {
    const { serverUrl, streamKey } = req.body;
    if (typeof serverUrl !== 'string' || typeof streamKey !== 'string' ||
        !serverUrl.trim() || !streamKey.trim()) {
      return res.status(400).json({ success: false, message: 'serverUrl and streamKey are required' });
    }
    if (!/^rtmps?:\/\//i.test(serverUrl.trim())) {
      return res.status(400).json({ success: false, message: 'serverUrl must start with rtmp:// or rtmps://' });
    }
    const data = await streamSettingsService.updateFacebookSettings({
      serverUrl: serverUrl.trim(),
      streamKey: streamKey.trim(),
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
    const session = await liveSessionService.endLiveSession(req.params.id, {
      preacherId: req.preacher?.id,
    });
    res.json({ success: true, data: session });
  } catch (err) { next(err); }
}

async function getCurrentLiveSession(req, res, next) {
  try {
    const session = await liveSessionService.getCurrentLiveSession();
    res.json({ success: true, data: session });
  } catch (err) { next(err); }
}

module.exports = {
  startLiveSession,
  endLiveSession,
  getCurrentLiveSession,
  updateFacebookSettings,
  getFacebookSettings,
};

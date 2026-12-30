const express = require('express');
const router = express.Router();
const liveSessionController = require('./live-session.controller');
const { authenticateAdmin, requireDevice, requirePastorOrAdmin } = require('../../middleware/auth');

// Every route requires an identity — none of these are public:
// reads need an app device, writes need a claimed preacher or admin,
// stream settings need the admin JWT (GET returns keys masked).
// Streaming settings cover the self-hosted ingest/playback (in-app
// watching) plus the optional Facebook relay — both admin-only.
router.put('/settings/streaming', authenticateAdmin, liveSessionController.updateStreamingSettings);
router.get('/settings/streaming', authenticateAdmin, liveSessionController.getStreamingSettings);
router.put('/settings/relay', authenticateAdmin, liveSessionController.updateRelaySettings);
router.get('/settings/relay', authenticateAdmin, liveSessionController.getRelaySettings);
router.get('/current', requireDevice, liveSessionController.getCurrentLiveSession);
router.get('/recordings', requireDevice, liveSessionController.listRecordings);
// Permanent deletion — pastor/admin only (members just watch).
router.delete('/recordings', requirePastorOrAdmin, liveSessionController.deleteRecordings);
router.post('/', requirePastorOrAdmin, liveSessionController.startLiveSession);
router.post('/:id/end', requirePastorOrAdmin, liveSessionController.endLiveSession);

module.exports = router;

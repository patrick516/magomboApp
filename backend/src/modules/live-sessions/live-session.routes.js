const express = require('express');
const router = express.Router();
const liveSessionController = require('./live-session.controller');
const { authenticateAdmin, requireDevice, requirePastorOrAdmin } = require('../../middleware/auth');

// Every route requires an identity — none of these are public:
// reads need an app device, writes need a claimed preacher or admin,
// stream settings need the admin JWT (GET returns the key masked).
router.put('/settings/facebook', authenticateAdmin, liveSessionController.updateFacebookSettings);
router.get('/settings/facebook', authenticateAdmin, liveSessionController.getFacebookSettings);
router.get('/current', requireDevice, liveSessionController.getCurrentLiveSession);
router.get('/recordings', requireDevice, liveSessionController.listRecordings);
// Permanent deletion — pastor/admin only (members just watch).
router.delete('/recordings', requirePastorOrAdmin, liveSessionController.deleteRecordings);
router.post('/', requirePastorOrAdmin, liveSessionController.startLiveSession);
router.post('/:id/end', requirePastorOrAdmin, liveSessionController.endLiveSession);

module.exports = router;

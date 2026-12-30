const express = require('express');
const router = express.Router();
const prayerRequestController = require('./prayer-request.controller');
const { requirePastorOrAdmin } = require('../../middleware/auth');

// Members submit without auth (deviceId travels in the body); every read
// and status change requires an approved preacher (or admin JWT).
router.post('/', prayerRequestController.createPrayerRequest);
router.get('/', requirePastorOrAdmin, prayerRequestController.listPrayerRequests);
router.post('/:id/claim', requirePastorOrAdmin, prayerRequestController.claimPrayerRequest);
router.post('/:id/prayed', requirePastorOrAdmin, prayerRequestController.markPrayedFor);

module.exports = router;

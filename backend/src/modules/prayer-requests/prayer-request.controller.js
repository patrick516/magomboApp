const prayerRequestService = require('./prayer-request.service');
const notificationService = require('../notifications/notification.service');

async function createPrayerRequest(req, res, next) {
  try {
    const { requesterName, isAnonymous, message, deviceId } = req.body;
    if (!message) {
      return res.status(400).json({ success: false, message: 'message is required' });
    }
    const request = await prayerRequestService.createPrayerRequest({ requesterName, isAnonymous, message, deviceId });
    // Tell every approved pastor there is a new request (never fails the submit).
    notificationService
      .notifyPreachers({
        type: 'PRAYER_REQUEST',
        title: 'New prayer request',
        body: message.length > 120 ? `${message.slice(0, 117)}...` : message,
        refId: request.id,
      })
      .catch(() => {});
    res.status(201).json({ success: true, data: request });
  } catch (err) { next(err); }
}

async function listPrayerRequests(req, res, next) {
  try {
    const { status, from, to } = req.query;
    const requests = await prayerRequestService.listPrayerRequests({ status, from, to });
    res.json({ success: true, data: requests });
  } catch (err) { next(err); }
}

// Atomic claim: only the first pastor to tap gets it (status NEW -> CHECKED);
// everyone else sees who already has it, so two pastors never work the same item.
async function claimPrayerRequest(req, res, next) {
  try {
    const claimerName = req.preacher?.name ?? 'Admin';
    const claimed = await prayerRequestService.claim(req.params.id, claimerName);
    if (claimed) {
      // Other pastors get a heads-up (exclude the claimer's own device).
      notificationService
        .notifyPreachers(
          {
            type: 'PRAYER_CLAIMED',
            title: 'Prayer request claimed',
            body: `${claimerName} marked a prayer request as a prayer item.`,
            refId: claimed.id,
          },
          { excludeDeviceId: req.header('x-device-id') ?? null },
        )
        .catch(() => {});
      return res.json({ success: true, data: claimed });
    }
    const existing = await prayerRequestService.getById(req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Prayer request not found' });
    }
    const who = existing.claimedBy ?? 'another pastor';
    return res.status(409).json({
      success: false,
      message: `Already claimed by ${who}`,
      data: existing,
    });
  } catch (err) { next(err); }
}

async function markPrayedFor(req, res, next) {
  try {
    const request = await prayerRequestService.markPrayedFor(req.params.id);
    res.json({ success: true, data: request });
  } catch (err) { next(err); }
}

module.exports = { createPrayerRequest, listPrayerRequests, claimPrayerRequest, markPrayedFor };

const testimonyService = require('./testimony.service');

async function createTestimony(req, res, next) {
  try {
    const { authorName, isAnonymous, message, deviceId } = req.body;
    if (!message) {
      return res.status(400).json({ success: false, message: 'message is required' });
    }
    const testimony = await testimonyService.createTestimony({ authorName, isAnonymous, message, deviceId });
    res.status(201).json({ success: true, data: testimony });
  } catch (err) { next(err); }
}

// Member view: everything not archived, published instantly.
async function listVisibleTestimonies(req, res, next) {
  try {
    const testimonies = await testimonyService.listVisibleTestimonies();
    res.json({ success: true, data: testimonies });
  } catch (err) { next(err); }
}

async function listAllTestimonies(req, res, next) {
  try {
    const { from, to, status } = req.query;
    const testimonies = await testimonyService.listAllTestimonies({ from, to, status });
    res.json({ success: true, data: testimonies });
  } catch (err) { next(err); }
}

// Global state: one pastor's read applies to every pastor.
async function markRead(req, res, next) {
  try {
    const testimony = await testimonyService.markRead(req.params.id);
    if (!testimony) {
      return res.status(404).json({ success: false, message: 'Testimony not found' });
    }
    res.json({ success: true, data: testimony });
  } catch (err) { next(err); }
}

async function setArchived(req, res, next) {
  try {
    const archived = req.body?.archived !== false;
    const testimony = await testimonyService.setArchived(req.params.id, archived);
    if (!testimony) {
      return res.status(404).json({ success: false, message: 'Testimony not found' });
    }
    res.json({ success: true, data: testimony });
  } catch (err) { next(err); }
}

async function deleteTestimony(req, res, next) {
  try {
    const testimony = await testimonyService.getById(req.params.id);
    if (!testimony) {
      return res.status(404).json({ success: false, message: 'Testimony not found' });
    }
    await testimonyService.deleteTestimony(req.params.id);
    res.json({ success: true, data: null });
  } catch (err) { next(err); }
}

async function updateStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'status must be PENDING, APPROVED, or REJECTED' });
    }
    const testimony = await testimonyService.updateStatus(req.params.id, status);
    res.json({ success: true, data: testimony });
  } catch (err) { next(err); }
}

module.exports = {
  createTestimony,
  listVisibleTestimonies,
  listAllTestimonies,
  markRead,
  setArchived,
  deleteTestimony,
  updateStatus,
};

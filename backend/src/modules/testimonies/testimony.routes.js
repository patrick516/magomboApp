const express = require('express');
const router = express.Router();
const testimonyController = require('./testimony.controller');
const { authenticateAdmin, requirePastorOrAdmin } = require('../../middleware/auth');

// Members: submit + browse (instant publish, archived items hidden).
router.post('/', testimonyController.createTestimony);
router.get('/', testimonyController.listVisibleTestimonies);

// Pastors (device) or admin (JWT): full list incl. archived + read/archive/delete.
router.get('/admin/all', requirePastorOrAdmin, testimonyController.listAllTestimonies);
router.patch('/:id/read', requirePastorOrAdmin, testimonyController.markRead);
router.patch('/:id/archive', requirePastorOrAdmin, testimonyController.setArchived);
router.delete('/:id', requirePastorOrAdmin, testimonyController.deleteTestimony);

// Legacy approval endpoint kept for compatibility (admin only).
router.patch('/:id/status', authenticateAdmin, testimonyController.updateStatus);

module.exports = router;

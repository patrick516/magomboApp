const express = require('express');
const router = express.Router();
const authController = require('./auth.controller');
const { authenticateAdmin, requireSuperAdmin } = require('../../middleware/auth');

// Public: the login page asks this first — while no accounts exist the
// portal renders the one-time super-admin registration instead.
router.get('/bootstrap-status', authController.bootstrapStatus);
// Public: one-time owner registration (403 once any account exists).
router.post('/register', authController.register);
router.post('/login', authController.login);
// First login with an invited temp password must land here.
router.post('/change-password', authenticateAdmin, authController.changePassword);
// Super admin only: list accounts + invite new portal users.
router.get('/admins', authenticateAdmin, requireSuperAdmin, authController.listAdmins);
router.post('/admins', authenticateAdmin, requireSuperAdmin, authController.inviteAdmin);

module.exports = router;

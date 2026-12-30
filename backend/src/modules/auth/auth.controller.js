const authService = require('./auth.service');

async function bootstrapStatus(req, res, next) {
  try {
    const data = await authService.bootstrapStatus();
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const data = await authService.registerSuperAdmin({ name, email, password });
    res.status(201).json({ success: true, data });
  } catch (err) { next(err); }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'email and password are required' });
    }
    const result = await authService.login(email, password);
    if (!result) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const data = await authService.changePassword({
      adminId: req.admin.adminId,
      currentPassword,
      newPassword,
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function listAdmins(req, res, next) {
  try {
    const data = await authService.listAdmins();
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function inviteAdmin(req, res, next) {
  try {
    const { name, email } = req.body;
    const data = await authService.inviteAdmin({ name, email }, req.admin);
    res.status(201).json({ success: true, data });
  } catch (err) { next(err); }
}

module.exports = {
  bootstrapStatus,
  register,
  login,
  changePassword,
  listAdmins,
  inviteAdmin,
};

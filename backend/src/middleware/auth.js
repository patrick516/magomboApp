const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');

function authenticateAdmin(req, res, next) {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // Invited admins hold a temporary password until they change it —
    // block every portal call except the change-password endpoint itself.
    if (
      decoded.mustChangePassword &&
      !req.originalUrl.includes('/auth/change-password')
    ) {
      return res.status(403).json({
        success: false,
        code: 'PASSWORD_CHANGE_REQUIRED',
        message: 'You must change your password before continuing',
      });
    }
    req.admin = decoded;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token expired' });
    }
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }
}

// SUPER_ADMIN only — portal owner actions (inviting admins, etc.).
// The role travels in the JWT issued at login.
function requireSuperAdmin(req, res, next) {
  if (req.admin?.role !== 'SUPER_ADMIN') {
    return res.status(403).json({
      success: false,
      message: 'Super admin access required',
    });
  }
  next();
}

// Any app install identifies itself with x-device-id (DeviceService).
// Used for member-facing reads: proves the caller is the app, not an
// anonymous script. The device id is not a secret credential — the
// write routes below carry the real check.
function requireDevice(req, res, next) {
  const deviceId = req.header('x-device-id');
  if (!deviceId) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }
  req.deviceId = deviceId;
  next();
}

// Pastor (or admin) only. Two accepted identities:
//  - Admin JWT (web dashboard) — req.admin set.
//  - x-device-id matching an APPROVED preacher profile. The device link
//    is established by the existing PIN claim/registration flow, so only
//    a device that registered or claimed the profile may start/end live.
async function requirePastorOrAdmin(req, res, next) {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (token) {
    try {
      req.admin = jwt.verify(token, process.env.JWT_SECRET);
      return next();
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        return res.status(401).json({ success: false, message: 'Token expired' });
      }
      return res.status(401).json({ success: false, message: 'Invalid token' });
    }
  }

  const deviceId = req.header('x-device-id');
  if (!deviceId) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }

  try {
    const preacher = await prisma.preacher.findFirst({
      where: { deviceId, status: 'APPROVED' },
      select: { id: true, name: true, status: true },
    });
    if (!preacher) {
      return res.status(403).json({
        success: false,
        message: 'A claimed, approved preacher profile is required to go live',
      });
    }
    req.preacher = preacher;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { authenticateAdmin, requireSuperAdmin, requireDevice, requirePastorOrAdmin };

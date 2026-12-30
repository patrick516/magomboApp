const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const prisma = require('../../lib/prisma');
const { sendAdminInvite } = require('./mailer');

const MIN_PASSWORD_LENGTH = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// Every portal token carries the claims the API needs to authorize
// without a DB hit: role (SUPER_ADMIN/ADMIN) and whether the password
// is still the temporary one from an invite.
function signToken(admin) {
  return jwt.sign(
    {
      adminId: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
      mustChangePassword: admin.mustChangePassword,
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' },
  );
}

function safeAdmin(admin) {
  return {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role,
    mustChangePassword: admin.mustChangePassword,
    createdAt: admin.createdAt,
  };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function validateCredentials({ name, email, password }) {
  if (!String(name || '').trim() || !email || !password) {
    throw httpError(400, 'name, email and password are required');
  }
  if (!EMAIL_RE.test(email)) {
    throw httpError(400, 'Enter a valid email address');
  }
  if (String(password).length < MIN_PASSWORD_LENGTH) {
    throw httpError(400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
}

// ---- bootstrap (first-run setup) ----

async function bootstrapStatus() {
  const count = await prisma.admin.count();
  return { needsSetup: count === 0 };
}

// One-time registration of the SUPER_ADMIN owner account. Only possible
// while zero admins exist — never seed data, never a second owner.
async function registerSuperAdmin({ name, email, password }) {
  const cleanEmail = normalizeEmail(email);
  validateCredentials({ name, email: cleanEmail, password });

  const count = await prisma.admin.count();
  if (count > 0) {
    throw httpError(403, 'Setup already completed — ask your super admin for an invitation');
  }

  const passwordHash = await bcrypt.hash(String(password), 10);
  const admin = await prisma.admin.create({
    data: {
      name: String(name).trim(),
      email: cleanEmail,
      passwordHash,
      role: 'SUPER_ADMIN',
      mustChangePassword: false,
    },
  });
  return { token: signToken(admin), admin: safeAdmin(admin) };
}

// ---- login / password change ----

async function login(email, password) {
  const admin = await prisma.admin.findUnique({
    where: { email: normalizeEmail(email) },
  });
  if (!admin) return null;

  const valid = await bcrypt.compare(String(password || ''), admin.passwordHash);
  if (!valid) return null;

  return { token: signToken(admin), admin: safeAdmin(admin) };
}

// First login with an invited temp password lands here (also usable to
// change a known password later). Clears mustChangePassword and returns
// a fresh token that no longer carries the flag.
async function changePassword({ adminId, currentPassword, newPassword }) {
  if (!currentPassword || !newPassword) {
    throw httpError(400, 'currentPassword and newPassword are required');
  }
  if (String(newPassword).length < MIN_PASSWORD_LENGTH) {
    throw httpError(400, `New password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  const admin = await prisma.admin.findUnique({ where: { id: adminId } });
  if (!admin) throw httpError(404, 'Account not found');

  const valid = await bcrypt.compare(String(currentPassword), admin.passwordHash);
  if (!valid) throw httpError(401, 'Current password is incorrect');

  const passwordHash = await bcrypt.hash(String(newPassword), 10);
  const updated = await prisma.admin.update({
    where: { id: adminId },
    data: { passwordHash, mustChangePassword: false },
  });
  return { token: signToken(updated), admin: safeAdmin(updated) };
}

// ---- super-admin management ----

async function listAdmins() {
  return prisma.admin.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      mustChangePassword: true,
      createdAt: true,
    },
  });
}

function generateTempPassword() {
  // e.g. Mag-7f3a9c21b4 — short enough to type, random enough to trust.
  return `Mag-${crypto.randomBytes(5).toString('hex')}`;
}

// Super admin invites a portal user: account is created with a random
// temporary password and mustChangePassword=true, so the very first
// login forces a new password. Email goes out when SMTP is configured;
// the response always carries the temp password + login link so the
// super admin can forward them (e.g. on WhatsApp) either way.
async function inviteAdmin({ name, email }, inviter) {
  const cleanEmail = normalizeEmail(email);
  if (!String(name || '').trim() || !cleanEmail) {
    throw httpError(400, 'name and email are required');
  }
  if (!EMAIL_RE.test(cleanEmail)) {
    throw httpError(400, 'Enter a valid email address');
  }

  const existing = await prisma.admin.findUnique({ where: { email: cleanEmail } });
  if (existing) throw httpError(409, 'An account with this email already exists');

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  const admin = await prisma.admin.create({
    data: {
      name: String(name).trim(),
      email: cleanEmail,
      passwordHash,
      role: 'ADMIN',
      mustChangePassword: true,
      invitedBy: inviter.adminId,
    },
  });

  const base = (process.env.FRONTEND_URL || 'https://magombo-app.vercel.app').replace(/\/+$/, '');
  const loginUrl = `${base}/login?email=${encodeURIComponent(cleanEmail)}`;
  const emailResult = await sendAdminInvite({
    to: cleanEmail,
    name: String(name).trim(),
    tempPassword,
    loginUrl,
  });

  return {
    admin: safeAdmin(admin),
    tempPassword,
    loginUrl,
    emailSent: emailResult.sent,
  };
}

module.exports = {
  bootstrapStatus,
  registerSuperAdmin,
  login,
  changePassword,
  listAdmins,
  inviteAdmin,
};

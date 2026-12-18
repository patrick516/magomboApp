const bcrypt = require("bcryptjs");
const prisma = require("../../lib/prisma");

// Fields safe to return publicly — pinHash is NEVER included here.
const SAFE_FIELDS = {
  id: true,
  deviceId: true,
  name: true,
  position: true,
  status: true,
  createdAt: true,
  _count: { select: { sermons: true } },
};

// Public: only approved preachers, for the "View Sermons" browse screen
async function listPreachers() {
  return prisma.preacher.findMany({
    where: { status: "APPROVED" },
    select: SAFE_FIELDS,
    orderBy: { name: "asc" },
  });
}

// Admin: everyone, including pending/rejected, with full details for review
async function listAllPreachers() {
  return prisma.preacher.findMany({
    select: SAFE_FIELDS,
    orderBy: { createdAt: "desc" },
  });
}

async function listPendingPreachers() {
  return prisma.preacher.findMany({
    where: { status: "PENDING" },
    select: SAFE_FIELDS,
    orderBy: { createdAt: "asc" },
  });
}

async function registerPreacher({ id, deviceId, name, position, pin }) {
  const pinHash = pin ? await bcrypt.hash(pin, 10) : undefined;

  if (id) {
    return prisma.preacher.upsert({
      where: { id },
      update: { deviceId, name, position, ...(pinHash && { pinHash }) },
      create: { id, deviceId, name, position, status: "PENDING", pinHash },
      select: SAFE_FIELDS,
    });
  }
  return prisma.preacher.create({
    data: { deviceId, name, position, status: "PENDING", pinHash },
    select: SAFE_FIELDS,
  });
}

// Search approved preachers by name — used by "I already have a profile"
// before the PIN step. Only safe fields, never pinHash.
async function searchPreachers(query) {
  return prisma.preacher.findMany({
    where: {
      status: "APPROVED",
      name: { contains: query, mode: "insensitive" },
    },
    select: SAFE_FIELDS,
    orderBy: { name: "asc" },
  });
}

// Verifies a PIN and, if correct, relinks this preacher to the new device.
async function claimPreacher(id, { pin, deviceId }) {
  const preacher = await prisma.preacher.findUnique({ where: { id } });
  if (!preacher) return { success: false, reason: "not_found" };

  if (!preacher.pinHash) {
    return { success: false, reason: "no_pin_set" };
  }

  const matches = await bcrypt.compare(pin, preacher.pinHash);
  if (!matches) {
    return { success: false, reason: "wrong_pin" };
  }

  const updated = await prisma.preacher.update({
    where: { id },
    data: { deviceId },
    select: SAFE_FIELDS,
  });

  return { success: true, preacher: updated };
}

async function approvePreacher(id) {
  return prisma.preacher.update({
    where: { id },
    data: { status: "APPROVED" },
    select: SAFE_FIELDS,
  });
}

async function rejectPreacher(id) {
  return prisma.preacher.update({
    where: { id },
    data: { status: "REJECTED" },
    select: SAFE_FIELDS,
  });
}

async function deletePreacher(id) {
  const sermons = await prisma.sermon.findMany({
    where: { preacherId: id },
    select: { id: true },
  });
  const sermonIds = sermons.map((s) => s.id);

  if (sermonIds.length > 0) {
    await prisma.preaching.deleteMany({
      where: { sermonId: { in: sermonIds } },
    });
    await prisma.sermon.deleteMany({ where: { preacherId: id } });
  }

  return prisma.preacher.delete({ where: { id } });
}

module.exports = {
  listPreachers,
  listAllPreachers,
  listPendingPreachers,
  registerPreacher,
  searchPreachers,
  claimPreacher,
  approvePreacher,
  rejectPreacher,
  deletePreacher,
};

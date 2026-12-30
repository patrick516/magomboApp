const prisma = require('../../lib/prisma');

async function createPrayerRequest({ requesterName, isAnonymous, message, deviceId }) {
  return prisma.prayerRequest.create({
    data: {
      requesterName: isAnonymous ? null : requesterName,
      isAnonymous: isAnonymous || false,
      message,
      deviceId,
    },
  });
}

async function listPrayerRequests({ status, from, to } = {}) {
  const where = {};
  if (status) where.status = status;
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }
  return prisma.prayerRequest.findMany({ where, orderBy: { createdAt: 'desc' } });
}

async function getById(id) {
  return prisma.prayerRequest.findUnique({ where: { id } });
}

// Atomic: only transitions NEW -> CHECKED. Returns null when someone else
// already claimed it (caller answers 409 with the claimer's name).
async function claim(id, claimedBy) {
  const result = await prisma.prayerRequest.updateMany({
    where: { id, status: 'NEW' },
    data: { status: 'CHECKED', claimedBy, claimedAt: new Date() },
  });
  if (result.count === 0) return null;
  return prisma.prayerRequest.findUnique({ where: { id } });
}

async function markPrayedFor(id) {
  return prisma.prayerRequest.update({
    where: { id },
    data: { status: 'PRAYED_FOR' },
  });
}

module.exports = { createPrayerRequest, listPrayerRequests, getById, claim, markPrayedFor };

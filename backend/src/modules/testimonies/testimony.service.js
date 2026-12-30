const prisma = require('../../lib/prisma');

// Instant publish: no approval step — the testimony goes live immediately.
async function createTestimony({ authorName, isAnonymous, message, deviceId }) {
  return prisma.testimony.create({
    data: {
      authorName: isAnonymous ? null : authorName,
      isAnonymous: isAnonymous || false,
      message,
      deviceId,
      status: 'APPROVED',
    },
  });
}

// Member feed: everything that has not been archived by a pastor.
async function listVisibleTestimonies() {
  return prisma.testimony.findMany({
    where: { archivedAt: null },
    orderBy: { createdAt: 'desc' },
  });
}

async function listAllTestimonies({ from, to, status } = {}) {
  const where = {};
  if (status) where.status = status;
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }
  return prisma.testimony.findMany({ where, orderBy: { createdAt: 'desc' } });
}

async function getById(id) {
  return prisma.testimony.findUnique({ where: { id } });
}

async function markRead(id) {
  const existing = await prisma.testimony.findUnique({ where: { id } });
  if (!existing) return null;
  if (existing.readAt) return existing;
  return prisma.testimony.update({ where: { id }, data: { readAt: new Date() } });
}

async function setArchived(id, archived) {
  const existing = await prisma.testimony.findUnique({ where: { id } });
  if (!existing) return null;
  return prisma.testimony.update({
    where: { id },
    data: { archivedAt: archived ? new Date() : null },
  });
}

async function deleteTestimony(id) {
  return prisma.testimony.delete({ where: { id } });
}

async function updateStatus(id, status) {
  return prisma.testimony.update({ where: { id }, data: { status } });
}

module.exports = {
  createTestimony,
  listVisibleTestimonies,
  listAllTestimonies,
  getById,
  markRead,
  setArchived,
  deleteTestimony,
  updateStatus,
};

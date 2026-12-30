const prisma = require("../../lib/prisma");

const LIMIT = 50;

async function listForDevice(deviceId) {
  return prisma.notification.findMany({
    where: { deviceId },
    orderBy: { createdAt: "desc" },
    take: LIMIT,
  });
}

async function markRead(deviceId, id) {
  // Only the owner's notification may be marked; updateMany gives us the
  // ownership check without a separate read.
  const result = await prisma.notification.updateMany({
    where: { id, deviceId, readAt: null },
    data: { readAt: new Date() },
  });
  if (result.count === 0) return null;
  return prisma.notification.findFirst({ where: { id, deviceId } });
}

async function markAllRead(deviceId) {
  await prisma.notification.updateMany({
    where: { deviceId, readAt: null },
    data: { readAt: new Date() },
  });
}

async function unreadCount(deviceId) {
  return prisma.notification.count({ where: { deviceId, readAt: null } });
}

// Fire-and-forget helper: notifications must never break the main action.
async function notifyMany(deviceIds, { type, title, body, refId = null }) {
  const targets = [...new Set(deviceIds)].filter(Boolean);
  if (targets.length === 0) return;
  await prisma.notification.createMany({
    data: targets.map((deviceId) => ({ deviceId, type, title, body, refId })),
  });
}

// Notify every approved preacher (used for prayer-request events).
async function notifyPreachers(
  { type, title, body, refId = null },
  { excludeDeviceId = null } = {},
) {
  const preachers = await prisma.preacher.findMany({
    where: { status: "APPROVED" },
    select: { deviceId: true },
  });
  const ids = preachers
    .map((p) => p.deviceId)
    .filter((id) => id && id !== excludeDeviceId);
  await notifyMany(ids, { type, title, body, refId });
}

module.exports = {
  listForDevice,
  markRead,
  markAllRead,
  unreadCount,
  notifyMany,
  notifyPreachers,
};

const prisma = require("../../lib/prisma");

async function createDonation({
  amount,
  category,
  method,
  reference,
  isAnonymous,
  donorFirstName,
  donorLastName,
  donorPosition,
  donorLocation,
  donorPhone,
  deviceId,
}) {
  return prisma.donation.create({
    data: {
      amount,
      category,
      method,
      reference,
      status: "PENDING",
      isAnonymous: isAnonymous || false,
      donorFirstName: isAnonymous ? null : donorFirstName,
      donorLastName: isAnonymous ? null : donorLastName,
      donorPosition: isAnonymous ? null : donorPosition,
      donorLocation: isAnonymous ? null : donorLocation,
      donorPhone,
      deviceId,
    },
  });
}

async function listDonations() {
  return prisma.donation.findMany({ orderBy: { createdAt: "desc" } });
}

async function getDonationById(id) {
  return prisma.donation.findUnique({ where: { id } });
}

async function updateStatus(id, status, failureReason) {
  return prisma.donation.update({
    where: { id },
    data: {
      status,
      ...(failureReason !== undefined ? { failureReason } : {}),
    },
  });
}

async function attachProviderTransaction(
  id,
  { providerTransactionId, customerReference },
) {
  return prisma.donation.update({
    where: { id },
    data: { providerTransactionId, customerReference },
  });
}

// Only resolves a donation from the webhook if it's still PENDING — makes
// the callback idempotent and stops a replayed/forged webhook from
// re-triggering an already-resolved donation.
async function resolveFromWebhook(id, { status, failureReason }) {
  return prisma.donation.updateMany({
    where: { id, status: "PENDING" },
    data: { status, ...(failureReason !== undefined ? { failureReason } : {}) },
  });
}

module.exports = {
  createDonation,
  listDonations,
  getDonationById,
  updateStatus,
  attachProviderTransaction,
  resolveFromWebhook,
};

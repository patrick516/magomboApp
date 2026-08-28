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

async function listDonations({ page = 1, limit = 20 } = {}) {
  const skip = (page - 1) * limit;
  const [donations, total] = await Promise.all([
    prisma.donation.findMany({
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.donation.count(),
  ]);
  return {
    donations,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

async function getDonationById(id) {
  return prisma.donation.findUnique({ where: { id } });
}

async function getStalePendingDonations(staleAfterMs) {
  return prisma.donation.findMany({
    where: {
      status: "PENDING",
      method: { in: ["MPAMBA", "AIRTEL"] },
      createdAt: { lt: new Date(Date.now() - staleAfterMs) },
    },
  });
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

// Only resolves a donation if it's still PENDING — makes both the webhook
// AND the reconciliation sweep idempotent, so neither can double-resolve
// or clobber a status the other already set.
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
  getStalePendingDonations,
  updateStatus,
  attachProviderTransaction,
  resolveFromWebhook,
};

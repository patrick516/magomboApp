const prisma = require("../../lib/prisma");

async function getOverview() {
  const [
    totalPreachers,
    pendingPreachers,
    approvedPreachers,
    totalSermons,
    totalPreachings,
    totalPlaysResult,
    totalDurationResult,
    totalDonationsResult,
    donationsByCategory,
  ] = await Promise.all([
    prisma.preacher.count(),
    prisma.preacher.count({ where: { status: "PENDING" } }),
    prisma.preacher.count({ where: { status: "APPROVED" } }),
    prisma.sermon.count(),
    prisma.preaching.count(),
    prisma.preaching.aggregate({ _sum: { playCount: true } }),
    prisma.preaching.aggregate({ _sum: { durationSeconds: true } }),
    prisma.donation.aggregate({
      _sum: { amount: true },
      _count: true,
      where: { status: "SUCCESS" },
    }),
    prisma.donation.groupBy({
      by: ["category"],
      _sum: { amount: true },
      _count: true,
      where: { status: "SUCCESS" },
    }),
  ]);

  return {
    preachers: {
      total: totalPreachers,
      pending: pendingPreachers,
      approved: approvedPreachers,
    },
    sermons: {
      total: totalSermons,
      totalParts: totalPreachings,
      totalHours:
        Math.round(
          ((totalDurationResult._sum.durationSeconds || 0) / 3600) * 10,
        ) / 10,
    },
    engagement: {
      totalPlays: totalPlaysResult._sum.playCount || 0,
    },
    donations: {
      totalAmount: totalDonationsResult._sum.amount || 0,
      totalCount: totalDonationsResult._count || 0,
      byCategory: donationsByCategory.map((d) => ({
        category: d.category,
        amount: d._sum.amount || 0,
        count: d._count,
      })),
    },
  };
}

async function getActivityOverTime(days = 30) {
  const since = new Date();
  since.setDate(since.getDate() - days);

  const sermons = await prisma.sermon.findMany({
    where: { createdAt: { gte: since } },
    select: { createdAt: true },
  });

  const preachings = await prisma.preaching.findMany({
    where: { createdAt: { gte: since } },
    select: { createdAt: true },
  });

  // Group by date (YYYY-MM-DD)
  const dailyCounts = {};
  for (let i = 0; i < days; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().split("T")[0];
    dailyCounts[key] = { date: key, sermons: 0, preachings: 0 };
  }

  sermons.forEach((s) => {
    const key = s.createdAt.toISOString().split("T")[0];
    if (dailyCounts[key]) dailyCounts[key].sermons++;
  });

  preachings.forEach((p) => {
    const key = p.createdAt.toISOString().split("T")[0];
    if (dailyCounts[key]) dailyCounts[key].preachings++;
  });

  return Object.values(dailyCounts).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

async function getRecentActivity(limit = 10) {
  const recentPreachings = await prisma.preaching.findMany({
    take: limit,
    orderBy: { createdAt: "desc" },
    include: {
      sermon: {
        select: {
          theme: true,
          preacher: { select: { name: true } },
        },
      },
    },
  });

  return recentPreachings.map((p) => ({
    id: p.id,
    theme: p.sermon.theme,
    preacherName: p.sermon.preacher.name,
    partNumber: p.partNumber,
    createdAt: p.createdAt,
  }));
}

async function getDeviceStats({ page = 1, limit = 20 } = {}) {
  const now = new Date();
  const startOfDay = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const daysAgo = (n) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);
  const safePage = Math.max(1, Math.floor(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit) || 20));

  const [total, activeToday, active7d, active30d, newToday, new7d, preachers, recent] =
    await Promise.all([
      prisma.appDevice.count(),
      prisma.appDevice.count({ where: { lastSeen: { gte: startOfDay } } }),
      prisma.appDevice.count({ where: { lastSeen: { gte: daysAgo(7) } } }),
      prisma.appDevice.count({ where: { lastSeen: { gte: daysAgo(30) } } }),
      prisma.appDevice.count({ where: { firstSeen: { gte: startOfDay } } }),
      prisma.appDevice.count({ where: { firstSeen: { gte: daysAgo(7) } } }),
      prisma.preacher.findMany({
        select: { deviceId: true, name: true, status: true },
      }),
      prisma.appDevice.findMany({
        orderBy: { lastSeen: "desc" },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
        select: { deviceId: true, firstSeen: true, lastSeen: true },
      }),
    ]);

  const preacherByDevice = new Map(
    preachers.map((p) => [p.deviceId, { name: p.name, status: p.status }]),
  );

  return {
    totals: {
      devices: total,
      activeToday,
      active7d,
      active30d,
      newToday,
      new7d,
    },
    preachers: {
      total: preachers.length,
      approved: preachers.filter((p) => p.status === "APPROVED").length,
    },
    recent: recent.map((d) => ({
      deviceId: d.deviceId,
      firstSeen: d.firstSeen,
      lastSeen: d.lastSeen,
      preacher: preacherByDevice.get(d.deviceId) || null,
    })),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

// Monthly report for the pastor's Insights screen. `month` is "YYYY-MM";
// everything is scoped to that calendar month (UTC).
async function getMonthlyReport(month) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month || "");
  if (!match) {
    const err = new Error("month must be in YYYY-MM format");
    err.status = 400;
    throw err;
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const start = new Date(Date.UTC(year, monthIndex, 1));
  const end = new Date(Date.UTC(year, monthIndex + 1, 1));
  const inMonth = { gte: start, lt: end };

  const [
    prayerByStatus,
    testimoniesShared,
    testimoniesRead,
    testimoniesArchived,
    devicesActive,
    devicesNew,
    devicesTotal,
    groupJoins,
    groupPosts,
    groupComments,
    groupMembers,
    liveRows,
    sermonThemes,
    recordings,
    donations,
    announcements,
  ] = await Promise.all([
    prisma.prayerRequest.groupBy({
      by: ["status"],
      _count: true,
      where: { createdAt: inMonth },
    }),
    prisma.testimony.count({ where: { createdAt: inMonth } }),
    prisma.testimony.count({ where: { readAt: inMonth } }),
    prisma.testimony.count({ where: { archivedAt: inMonth } }),
    prisma.appDevice.count({ where: { lastSeen: inMonth } }),
    prisma.appDevice.count({ where: { firstSeen: inMonth } }),
    prisma.appDevice.count(),
    prisma.groupMembership.count({ where: { joinedAt: inMonth } }),
    prisma.groupPost.count({ where: { createdAt: inMonth } }),
    prisma.groupComment.count({ where: { createdAt: inMonth } }),
    prisma.groupMembership.count(),
    prisma.liveSession.findMany({
      where: { startedAt: inMonth },
      select: { startedAt: true, endedAt: true },
    }),
    prisma.sermon.count({ where: { createdAt: inMonth } }),
    prisma.preaching.count({ where: { createdAt: inMonth } }),
    prisma.donation.aggregate({
      _sum: { amount: true },
      _count: true,
      where: { createdAt: inMonth, status: "SUCCESS" },
    }),
    prisma.announcement.count({ where: { createdAt: inMonth } }),
  ]);

  const prayerCount = (status) =>
    prayerByStatus.find((row) => row.status === status)?._count ?? 0;

  const liveMinutes = liveRows.reduce((sum, row) => {
    if (!row.endedAt) return sum;
    return sum + (row.endedAt.getTime() - row.startedAt.getTime()) / 60000;
  }, 0);

  return {
    month: match[0],
    prayerRequests: {
      new: prayerCount("NEW"),
      checked: prayerCount("CHECKED"),
      done: prayerCount("PRAYED_FOR"),
      total:
        prayerCount("NEW") + prayerCount("CHECKED") + prayerCount("PRAYED_FOR"),
    },
    testimonies: {
      shared: testimoniesShared,
      read: testimoniesRead,
      archived: testimoniesArchived,
    },
    appUsers: {
      active: devicesActive,
      new: devicesNew,
      total: devicesTotal,
    },
    groups: {
      joins: groupJoins,
      posts: groupPosts,
      comments: groupComments,
      members: groupMembers,
    },
    live: {
      sessions: liveRows.length,
      minutes: Math.round(liveMinutes),
    },
    sermons: {
      themes: sermonThemes,
      recordings,
    },
    donations: {
      count: donations._count || 0,
      amount: donations._sum.amount || 0,
    },
    announcements: { count: announcements },
  };
}

module.exports = {
  getOverview,
  getActivityOverTime,
  getRecentActivity,
  getDeviceStats,
  getMonthlyReport,
};

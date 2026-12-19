// Device analytics service: app_devices counts + preacher linkage by
// device_id. Run: node --test src/modules/analytics/
const { test } = require("node:test");
const assert = require("node:assert/strict");

const calls = {};
const prismaStub = {
  appDevice: {
    count: async (args = {}) => {
      calls.counts = calls.counts || [];
      calls.counts.push(args.where || {});
      return 7;
    },
    findMany: async (args) => {
      calls.findMany = args;
      return [
        {
          deviceId: "android-device-a",
          firstSeen: new Date("2026-12-01T00:00:00Z"),
          lastSeen: new Date("2026-12-19T10:00:00Z"),
        },
        {
          deviceId: "android-device-b",
          firstSeen: new Date("2026-12-18T00:00:00Z"),
          lastSeen: new Date("2026-12-18T12:00:00Z"),
        },
      ];
    },
  },
  preacher: {
    findMany: async (args) => {
      calls.preacherFindMany = args;
      return [
        { deviceId: "android-device-a", name: "Rev. One", status: "APPROVED" },
        { deviceId: "other", name: "Rev. Two", status: "PENDING" },
      ];
    },
  },
};

const prismaPath = require.resolve("../../lib/prisma");
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  exports: prismaStub,
};

const service = require("./analytics.service");

test("getDeviceStats returns totals, preacher split and paginated devices", async () => {
  const stats = await service.getDeviceStats({ page: 2, limit: 10 });

  assert.equal(stats.totals.devices, 7);
  assert.equal(stats.totals.activeToday, 7);
  assert.ok(stats.totals.new7d >= 0);
  assert.equal(stats.preachers.total, 2);
  assert.equal(stats.preachers.approved, 1);

  // Recent list joins preacher info by device id, null when not a preacher.
  assert.equal(stats.recent.length, 2);
  assert.deepEqual(stats.recent[0].preacher, {
    name: "Rev. One",
    status: "APPROVED",
  });
  assert.equal(stats.recent[1].preacher, null);

  // Pagination: page 2 of size 10 skips 10 rows; response carries totals.
  assert.equal(calls.findMany.skip, 10);
  assert.equal(calls.findMany.take, 10);
  assert.deepEqual(calls.findMany.orderBy, { lastSeen: "desc" });
  assert.deepEqual(stats.pagination, {
    page: 2,
    limit: 10,
    total: 7,
    totalPages: 1,
  });
});

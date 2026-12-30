const express = require("express");
const router = express.Router();
const analyticsController = require("./analytics.controller");
const { authenticateAdmin, requirePastorOrAdmin } = require("../../middleware/auth");

router.get("/overview", authenticateAdmin, analyticsController.getOverview);
router.get(
  "/activity",
  authenticateAdmin,
  analyticsController.getActivityOverTime,
);
router.get("/recent", authenticateAdmin, analyticsController.getRecentActivity);
router.get("/devices", authenticateAdmin, analyticsController.getDeviceStats);
// Monthly report for the mobile Insights screen — pastors (device) or admin.
router.get(
  "/monthly",
  requirePastorOrAdmin,
  analyticsController.getMonthlyReport,
);

module.exports = router;

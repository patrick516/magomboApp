const analyticsService = require("./analytics.service");

async function getOverview(req, res, next) {
  try {
    const overview = await analyticsService.getOverview();
    res.json({ success: true, data: overview });
  } catch (err) {
    next(err);
  }
}

async function getActivityOverTime(req, res, next) {
  try {
    const days = req.query.days ? Number(req.query.days) : 30;
    const activity = await analyticsService.getActivityOverTime(days);
    res.json({ success: true, data: activity });
  } catch (err) {
    next(err);
  }
}

async function getRecentActivity(req, res, next) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 10;
    const activity = await analyticsService.getRecentActivity(limit);
    res.json({ success: true, data: activity });
  } catch (err) {
    next(err);
  }
}

async function getDeviceStats(req, res, next) {
  try {
    const stats = await analyticsService.getDeviceStats({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    });
    res.json({ success: true, data: stats });
  } catch (err) {
    next(err);
  }
}

async function getMonthlyReport(req, res, next) {
  try {
    const now = new Date();
    const defaultMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const report = await analyticsService.getMonthlyReport(
      req.query.month || defaultMonth,
    );
    res.json({ success: true, data: report });
  } catch (err) {
    if (err.status === 400) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next(err);
  }
}

module.exports = {
  getOverview,
  getActivityOverTime,
  getRecentActivity,
  getDeviceStats,
  getMonthlyReport,
};

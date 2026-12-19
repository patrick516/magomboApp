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

module.exports = {
  getOverview,
  getActivityOverTime,
  getRecentActivity,
  getDeviceStats,
};

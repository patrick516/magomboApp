require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

const prisma = require("./src/lib/prisma");

const preacherRoutes = require("./src/modules/preachers/preacher.routes");
const sermonRoutes = require("./src/modules/sermons/sermon.routes");
const preachingRoutes = require("./src/modules/preachings/preaching.routes");
const donationRoutes = require("./src/modules/donations/donation.routes");
const {
  reconcileStalePendingDonations,
} = require("./src/payments/channels/reconciliation");
const analyticsRoutes = require("./src/modules/analytics/analytics.routes");
const authRoutes = require("./src/modules/auth/auth.routes");
const liveSessionRoutes = require("./src/modules/live-sessions/live-session.routes");
const announcementRoutes = require("./src/modules/announcements/announcement.routes");
const prayerRequestRoutes = require("./src/modules/prayer-requests/prayer-request.routes");
const testimonyRoutes = require("./src/modules/testimonies/testimony.routes");
const smallGroupRoutes = require("./src/modules/small-groups/small-group.routes");
const notificationRoutes = require("./src/modules/notifications/notification.routes");
const siteBannerRoutes = require("./src/modules/site-banners/site-banner.routes");
const appUpdateRoutes = require("./src/modules/app-updates/app-updates.routes");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());
app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "http://localhost:3000",
      "http://localhost:3001",
      "https://magombo-app.vercel.app",
      // CORS_ORIGIN may hold several origins, comma-separated
      ...(process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(",")
            .map((o) => o.trim())
            .filter(Boolean)
        : []),
    ],
    credentials: true,
  }),
);
app.use(morgan("dev"));
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Passive app-usage tracking: every install identifies itself with
// x-device-id (the home screen polls /live-sessions/current every 45s),
// so simply recording each check-in gives us user analytics without
// asking members to register. Fire-and-forget — tracking never delays
// or fails a real response.
app.use((req, res, next) => {
  const deviceId = req.header("x-device-id");
  if (deviceId && deviceId.length <= 250) {
    prisma.appDevice
      .upsert({
        where: { deviceId },
        update: { lastSeen: new Date() },
        create: { deviceId },
      })
      .catch(() => {});
  }
  next();
});

app.use("/uploads", express.static("uploads"));

app.use("/api/preachers", preacherRoutes);
app.use("/api/sermons", sermonRoutes);
app.use("/api/preachings", preachingRoutes);
app.use("/api/donations", donationRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/live-sessions", liveSessionRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/prayer-requests", prayerRequestRoutes);
app.use("/api/testimonies", testimonyRoutes);
app.use("/api/small-groups", smallGroupRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/website/banners", siteBannerRoutes);
app.use("/api/app", appUpdateRoutes);

app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
  });
});

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

app.use((err, req, res, next) => {
  console.error("Server error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
  });
});

const gracefulShutdown = () => {
  console.log("\nShutting down...");
  prisma
    .$disconnect()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
};
process.on("SIGTERM", gracefulShutdown);
process.on("SIGINT", gracefulShutdown);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);

  // Sweep for donations stuck PENDING (e.g. donor abandoned the USSD
  // prompt, or Malipo's webhook never arrived) every 2 minutes.
  const RECONCILE_INTERVAL_MS = 2 * 60 * 1000;
  setInterval(() => {
    reconcileStalePendingDonations().catch((err) =>
      console.error("[reconciliation] Sweep failed:", err.message),
    );
  }, RECONCILE_INTERVAL_MS);
});

module.exports = app;

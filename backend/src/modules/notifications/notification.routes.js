const express = require("express");
const router = express.Router();
const notificationController = require("./notification.controller");
const { requireDevice } = require("../../middleware/auth");

router.get("/", requireDevice, notificationController.listNotifications);
router.post(
  "/read-all",
  requireDevice,
  notificationController.markAllRead,
);
router.post("/:id/read", requireDevice, notificationController.markRead);

module.exports = router;

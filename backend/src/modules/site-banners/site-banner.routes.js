const express = require("express");
const multer = require("multer");
const router = express.Router();
const controller = require("./site-banner.controller");
const { authenticateAdmin } = require("../../middleware/auth");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
});

// Public: the website reads the active banners. Admin: portal manages them.
router.get("/", controller.listActive);
router.get("/all", authenticateAdmin, controller.listAll);
router.post("/upload", authenticateAdmin, upload.single("image"), controller.uploadBannerImage);
router.post("/", authenticateAdmin, controller.createBanner);
router.put("/:id", authenticateAdmin, controller.updateBanner);
router.delete("/:id", authenticateAdmin, controller.deleteBanner);

module.exports = router;

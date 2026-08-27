const express = require("express");
const router = express.Router();
const donationController = require("./donation.controller");
const { authenticateAdmin } = require("../../middleware/auth");

router.post("/", donationController.createDonation);
router.get("/", authenticateAdmin, donationController.listDonations);
router.get(
  "/malipo-balance",
  authenticateAdmin,
  donationController.getMalipoBalance,
);
router.get("/:id/status", donationController.getDonationStatus);
router.patch("/:id/status", authenticateAdmin, donationController.updateStatus);
router.post("/webhook", donationController.malipoWebhook);

module.exports = router;

const express = require("express");
const fs = require("fs");
const path = require("path");
const router = express.Router();

const releaseDir = path.join(__dirname, "..", "..", "..", "app-release");
const manifestPath = path.join(releaseDir, "latest.json");
const apkPath = path.join(releaseDir, "latest.apk");

// Version manifest for the in-app updater (secondary channel — GitHub
// Releases is the primary). 404s until a manifest is deployed to the VPS.
router.get("/version", (req, res) => {
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    res.json({ success: true, data: manifest });
  } catch {
    res.status(404).json({ success: false, message: "No app release published" });
  }
});

// Streams the current APK to the in-app updater. 404s until deployed.
router.get("/apk", (req, res) => {
  if (!fs.existsSync(apkPath)) {
    return res.status(404).json({ success: false, message: "No APK published" });
  }
  res.download(apkPath, "Magombo-App.apk");
});

module.exports = router;

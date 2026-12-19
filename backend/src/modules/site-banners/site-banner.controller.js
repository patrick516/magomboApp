const service = require("./site-banner.service");
const {
  isCloudinaryConfigured,
  uploadImageBuffer,
} = require("../../lib/cloudinary");

async function listActive(req, res, next) {
  try {
    const banners = await service.listActive();
    res.json({ success: true, data: banners });
  } catch (err) {
    next(err);
  }
}

async function listAll(req, res, next) {
  try {
    const banners = await service.listAll();
    res.json({ success: true, data: banners });
  } catch (err) {
    next(err);
  }
}

async function createBanner(req, res, next) {
  try {
    const { imageUrl, title, subtitle, sortOrder } = req.body;
    if (!imageUrl || typeof imageUrl !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "imageUrl is required" });
    }
    if (!/^https?:\/\//.test(imageUrl)) {
      return res
        .status(400)
        .json({ success: false, message: "imageUrl must be http(s)" });
    }
    if (subtitle != null && typeof subtitle !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "subtitle must be a string" });
    }
    const banner = await service.create({
      imageUrl,
      title,
      subtitle,
      sortOrder,
    });
    res.status(201).json({ success: true, data: banner });
  } catch (err) {
    next(err);
  }
}

async function updateBanner(req, res, next) {
  try {
    const { imageUrl, title, subtitle, sortOrder, active } = req.body;
    if (imageUrl !== undefined && !/^https?:\/\//.test(String(imageUrl))) {
      return res
        .status(400)
        .json({ success: false, message: "imageUrl must be http(s)" });
    }
    if (subtitle != null && typeof subtitle !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "subtitle must be a string" });
    }
    const banner = await service.update(req.params.id, {
      imageUrl,
      title,
      subtitle,
      sortOrder,
      active,
    });
    res.json({ success: true, data: banner });
  } catch (err) {
    next(err);
  }
}

async function uploadBannerImage(req, res, next) {
  try {
    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Image uploads are not configured on this server",
      });
    }
    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: "No image file provided" });
    }
    if (!/^image\//.test(req.file.mimetype || "")) {
      return res
        .status(400)
        .json({ success: false, message: "File must be an image" });
    }
    const url = await uploadImageBuffer(req.file.buffer);
    res.status(201).json({ success: true, data: { url } });
  } catch (err) {
    next(err);
  }
}

async function deleteBanner(req, res, next) {
  try {
    await service.remove(req.params.id);
    res.json({ success: true, data: null });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listActive,
  listAll,
  createBanner,
  updateBanner,
  deleteBanner,
  uploadBannerImage,
};

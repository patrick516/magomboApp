const service = require("./site-banner.service");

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
    const { imageUrl, title, sortOrder } = req.body;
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
    const banner = await service.create({ imageUrl, title, sortOrder });
    res.status(201).json({ success: true, data: banner });
  } catch (err) {
    next(err);
  }
}

async function updateBanner(req, res, next) {
  try {
    const { imageUrl, title, sortOrder, active } = req.body;
    if (imageUrl !== undefined && !/^https?:\/\//.test(String(imageUrl))) {
      return res
        .status(400)
        .json({ success: false, message: "imageUrl must be http(s)" });
    }
    const banner = await service.update(req.params.id, {
      imageUrl,
      title,
      sortOrder,
      active,
    });
    res.json({ success: true, data: banner });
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
};

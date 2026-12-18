const preacherService = require("./preacher.service");

async function listPreachers(req, res, next) {
  try {
    const preachers = await preacherService.listPreachers();
    res.json({ success: true, data: preachers });
  } catch (err) {
    next(err);
  }
}

async function listAllPreachers(req, res, next) {
  try {
    const preachers = await preacherService.listAllPreachers();
    res.json({ success: true, data: preachers });
  } catch (err) {
    next(err);
  }
}

async function listPendingPreachers(req, res, next) {
  try {
    const preachers = await preacherService.listPendingPreachers();
    res.json({ success: true, data: preachers });
  } catch (err) {
    next(err);
  }
}

async function registerPreacher(req, res, next) {
  try {
    const { id, deviceId, name, position, pin } = req.body;
    if (!deviceId || !name) {
      return res
        .status(400)
        .json({ success: false, message: "deviceId and name are required" });
    }
    const preacher = await preacherService.registerPreacher({
      id,
      deviceId,
      name,
      position,
      pin,
    });
    res.status(201).json({ success: true, data: preacher });
  } catch (err) {
    next(err);
  }
}

async function searchPreachers(req, res, next) {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Provide at least 2 characters to search",
        });
    }
    const preachers = await preacherService.searchPreachers(q.trim());
    res.json({ success: true, data: preachers });
  } catch (err) {
    next(err);
  }
}

async function claimPreacher(req, res, next) {
  try {
    const { pin, deviceId } = req.body;
    if (!pin || !deviceId) {
      return res
        .status(400)
        .json({ success: false, message: "pin and deviceId are required" });
    }

    const result = await preacherService.claimPreacher(req.params.id, {
      pin,
      deviceId,
    });

    if (!result.success) {
      const messages = {
        not_found: "Preacher not found.",
        no_pin_set:
          "This profile has no PIN set yet. Please contact the church office.",
        wrong_pin: "Incorrect PIN. Please try again.",
      };
      return res
        .status(401)
        .json({ success: false, message: messages[result.reason] });
    }

    res.json({ success: true, data: result.preacher });
  } catch (err) {
    next(err);
  }
}

async function approvePreacher(req, res, next) {
  try {
    const preacher = await preacherService.approvePreacher(req.params.id);
    res.json({ success: true, data: preacher });
  } catch (err) {
    next(err);
  }
}

async function rejectPreacher(req, res, next) {
  try {
    const preacher = await preacherService.rejectPreacher(req.params.id);
    res.json({ success: true, data: preacher });
  } catch (err) {
    next(err);
  }
}

async function deletePreacher(req, res, next) {
  try {
    await preacherService.deletePreacher(req.params.id);
    res.json({ success: true, message: "Preacher and their sermons deleted" });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listPreachers,
  listAllPreachers,
  listPendingPreachers,
  registerPreacher,
  searchPreachers,
  claimPreacher,
  approvePreacher,
  rejectPreacher,
  deletePreacher,
};

const express = require("express");
const router = express.Router();
const smallGroupController = require("./small-group.controller");
const { authenticateAdmin, requireDevice } = require("../../middleware/auth");

router.get("/", smallGroupController.listSmallGroups);
router.post("/", authenticateAdmin, smallGroupController.createSmallGroup);
router.patch("/:id", authenticateAdmin, smallGroupController.updateSmallGroup);
router.delete("/:id", authenticateAdmin, smallGroupController.deleteSmallGroup);

router.get("/:id", smallGroupController.getSmallGroup);

// Writes identify the caller with x-device-id (membership, posts, comments).
router.post("/:id/join", requireDevice, smallGroupController.joinGroup);
router.post("/:id/leave", requireDevice, smallGroupController.leaveGroup);

router.get("/:id/posts", smallGroupController.listPosts);
router.post("/:id/posts", requireDevice, smallGroupController.createPost);
router.post(
  "/:groupId/posts/:postId/comments",
  requireDevice,
  smallGroupController.createComment,
);

module.exports = router;

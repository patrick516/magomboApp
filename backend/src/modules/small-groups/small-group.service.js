const prisma = require("../../lib/prisma");
const notificationService = require("../notifications/notification.service");

async function listSmallGroups() {
  // _count so the list screen can show real member numbers.
  return prisma.smallGroup.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { memberships: true } } },
  });
}

async function createSmallGroup(data) {
  return prisma.smallGroup.create({ data });
}

async function updateSmallGroup(id, data) {
  return prisma.smallGroup.update({ where: { id }, data });
}

async function deleteSmallGroup(id) {
  const existing = await prisma.smallGroup.findUnique({ where: { id } });
  if (!existing) {
    const err = new Error("Group not found");
    err.status = 404;
    throw err;
  }
  // Remove memberships/posts first (no cascade configured).
  await prisma.groupMembership.deleteMany({ where: { groupId: id } });
  const posts = await prisma.groupPost.findMany({
    where: { groupId: id },
    select: { id: true },
  });
  if (posts.length > 0) {
    await prisma.groupComment.deleteMany({
      where: { postId: { in: posts.map((p) => p.id) } },
    });
  }
  await prisma.groupPost.deleteMany({ where: { groupId: id } });
  await prisma.smallGroup.delete({ where: { id } });
}

async function getSmallGroup(id) {
  return prisma.smallGroup.findUnique({
    where: { id },
    include: { _count: { select: { memberships: true } } },
  });
}

class ExclusiveGroupError extends Error {
  constructor(currentGroup) {
    super(`You have already joined ${currentGroup.name}. Leave it first to join another group.`);
    this.status = 409;
    this.currentGroup = currentGroup;
  }
}

async function joinGroup(groupId, { deviceId, memberName }) {
  const group = await prisma.smallGroup.findUnique({ where: { id: groupId } });
  if (!group) {
    const err = new Error("Group not found");
    err.status = 404;
    throw err;
  }

  if (group.isExclusive) {
    // One exclusive group per device (Youth / Women / Men).
    const existing = await prisma.groupMembership.findFirst({
      where: { deviceId, group: { isExclusive: true }, NOT: { groupId } },
      include: { group: { select: { id: true, name: true } } },
    });
    if (existing) throw new ExclusiveGroupError(existing.group);
  }

  const alreadyMember = await prisma.groupMembership.findUnique({
    where: { groupId_deviceId: { groupId, deviceId } },
  });

  const membership = await prisma.groupMembership.upsert({
    where: { groupId_deviceId: { groupId, deviceId } },
    update: { memberName },
    create: { groupId, deviceId, memberName },
  });

  if (!alreadyMember) {
    // Tell the other members someone joined (never fails the join).
    const others = await prisma.groupMembership.findMany({
      where: { groupId, NOT: { deviceId } },
      select: { deviceId: true },
    });
    notificationService
      .notifyMany(
        others.map((m) => m.deviceId),
        {
          type: "GROUP_JOIN",
          title: "Someone joined your group",
          body: `${memberName} joined ${group.name}.`,
          refId: groupId,
        },
      )
      .catch(() => {});
  }

  return membership;
}

async function leaveGroup(groupId, deviceId) {
  return prisma.groupMembership.deleteMany({
    where: { groupId, deviceId },
  });
}

async function isMember(groupId, deviceId) {
  const membership = await prisma.groupMembership.findUnique({
    where: { groupId_deviceId: { groupId, deviceId } },
  });
  return !!membership;
}

async function listPosts(groupId) {
  return prisma.groupPost.findMany({
    where: { groupId },
    include: { comments: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
}

async function createPost(groupId, { deviceId, authorName, message }) {
  return prisma.groupPost.create({
    data: { groupId, deviceId, authorName, message },
  });
}

async function createComment(postId, { deviceId, authorName, message }) {
  return prisma.groupComment.create({
    data: { postId, deviceId, authorName, message },
  });
}

module.exports = {
  listSmallGroups,
  createSmallGroup,
  updateSmallGroup,
  deleteSmallGroup,
  getSmallGroup,
  joinGroup,
  leaveGroup,
  isMember,
  listPosts,
  createPost,
  createComment,
};

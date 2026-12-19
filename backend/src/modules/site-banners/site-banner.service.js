const prisma = require("../../lib/prisma");

async function listActive() {
  return prisma.siteBanner.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, imageUrl: true, title: true, sortOrder: true },
  });
}

async function listAll() {
  return prisma.siteBanner.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

async function create({ imageUrl, title, sortOrder }) {
  const max = await prisma.siteBanner.aggregate({ _max: { sortOrder: true } });
  return prisma.siteBanner.create({
    data: {
      imageUrl,
      title: title || null,
      sortOrder:
        typeof sortOrder === "number" ? sortOrder : (max._max.sortOrder ?? 0) + 1,
    },
  });
}

async function update(id, { imageUrl, title, sortOrder, active }) {
  const data = {};
  if (imageUrl !== undefined) data.imageUrl = imageUrl;
  if (title !== undefined) data.title = title || null;
  if (sortOrder !== undefined) data.sortOrder = sortOrder;
  if (active !== undefined) data.active = Boolean(active);
  return prisma.siteBanner.update({ where: { id }, data });
}

async function remove(id) {
  await prisma.siteBanner.delete({ where: { id } });
}

module.exports = { listActive, listAll, create, update, remove };

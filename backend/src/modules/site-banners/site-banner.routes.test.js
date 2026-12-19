// Website banner routes: public read of active banners, admin-only writes.
// Run: node --test src/modules/site-banners/
process.env.JWT_SECRET = "test-secret";
// Dummy Cloudinary config so the upload route passes the "configured" gate
// (validation happens before any network call in these tests).
process.env.CLOUDINARY_CLOUD_NAME ||= "test-cloud";
process.env.CLOUDINARY_API_KEY ||= "test-key";
process.env.CLOUDINARY_API_SECRET ||= "test-secret";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");

const state = { banners: [], calls: {} };
const prismaStub = {
  siteBanner: {
    findMany: async (args) => {
      state.calls.findMany = args;
      if (args && args.where && args.where.active) {
        return state.banners.filter((b) => b.active);
      }
      return state.banners;
    },
    aggregate: async () => ({ _max: { sortOrder: 2 } }),
    create: async (args) => {
      const row = {
        id: `b${state.banners.length + 1}`,
        title: null,
        sortOrder: 3,
        active: true,
        ...args.data,
      };
      state.banners.push(row);
      return row;
    },
    update: async (args) => {
      const row = state.banners.find((b) => b.id === args.where.id);
      Object.assign(row, args.data);
      return row;
    },
    delete: async (args) => {
      state.banners = state.banners.filter((b) => b.id !== args.where.id);
      return {};
    },
  },
};

const prismaPath = require.resolve("../../lib/prisma");
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  exports: prismaStub,
};

const routes = require("./site-banner.routes");
const app = express();
app.use(express.json());
app.use("/api/website/banners", routes);
app.use((err, req, res, _next) => {
  res.status(err.status || 500).json({ success: false, message: err.message });
});

let server;
let base;
const ADMIN = jwt.sign(
  { sub: "admin-1", email: "admin@test" },
  process.env.JWT_SECRET,
);

before(async () => {
  state.banners = [
    { id: "b1", imageUrl: "https://x.test/1.jpg", title: "One", sortOrder: 1, active: true },
    { id: "b2", imageUrl: "https://x.test/2.jpg", title: "Two", sortOrder: 2, active: false },
  ];
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test("public GET returns only active banners", async () => {
  const res = await fetch(`${base}/api/website/banners`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.data.length, 1);
  assert.equal(body.data[0].id, "b1");
});

test("writes without admin token are rejected", async () => {
  const res = await fetch(`${base}/api/website/banners`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageUrl: "https://x.test/3.jpg" }),
  });
  assert.equal(res.status, 401);
});

test("admin can create a banner (http(s) enforced)", async () => {
  const bad = await fetch(`${base}/api/website/banners`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ADMIN}` },
    body: JSON.stringify({ imageUrl: "javascript:alert(1)" }),
  });
  assert.equal(bad.status, 400);

  const ok = await fetch(`${base}/api/website/banners`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ADMIN}` },
    body: JSON.stringify({
      imageUrl: "https://x.test/3.jpg",
      title: "Three",
      subtitle: "9 Aug 2026 · 8AM–11AM",
    }),
  });
  const body = await ok.json();
  assert.equal(ok.status, 201);
  assert.equal(body.data.title, "Three");
  assert.equal(body.data.subtitle, "9 Aug 2026 · 8AM–11AM");
  assert.equal(state.banners.length, 3);
});

test("admin can delete a banner", async () => {
  const res = await fetch(`${base}/api/website/banners/b3`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${ADMIN}` },
  });
  assert.equal(res.status, 200);
  assert.equal(state.banners.length, 2);
});

test("upload endpoint: auth required, image file required", async () => {
  // Route wiring: rejects callers without an admin token.
  const noAuth = await fetch(`${base}/api/website/banners/upload`, {
    method: "POST",
  });
  assert.equal(noAuth.status, 401);

  // Admin token but no file body.
  const noFile = await fetch(`${base}/api/website/banners/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${ADMIN}` },
  });
  assert.equal(noFile.status, 400);
  const body = await noFile.json();
  assert.match(body.message, /image/i);
});

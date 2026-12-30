// Bootstrap registration, super-admin invites, forced password change.
// Run: node --test src/modules/auth/
process.env.JWT_SECRET = 'test-secret';
delete process.env.SMTP_HOST; // invite falls back to dashboard delivery

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const realFetch = global.fetch;

// ---- prisma stub, installed before any app module is required ----
const state = { admins: [], calls: {} };

const prismaStub = {
  admin: {
    count: async () => state.admins.length,
    findUnique: async (args) => {
      state.calls.adminFindUnique = args;
      if (args.where.id) return state.admins.find((a) => a.id === args.where.id) ?? null;
      return state.admins.find((a) => a.email === args.where.email) ?? null;
    },
    create: async (args) => {
      state.calls.adminCreate = args;
      const row = {
        id: `adm-${state.admins.length + 1}`,
        createdAt: new Date().toISOString(),
        ...args.data,
      };
      state.admins.push(row);
      return row;
    },
    update: async (args) => {
      state.calls.adminUpdate = args;
      const row = state.admins.find((a) => a.id === args.where.id);
      Object.assign(row, args.data);
      return row;
    },
    findMany: async (args) => {
      state.calls.adminFindMany = args;
      return state.admins.map((a) => ({
        id: a.id,
        email: a.email,
        name: a.name,
        role: a.role,
        mustChangePassword: a.mustChangePassword,
        createdAt: a.createdAt,
      }));
    },
  },
};

const prismaPath = require.resolve('../../lib/prisma');
require.cache[prismaPath] = {
  id: prismaPath, filename: prismaPath, loaded: true, exports: prismaStub,
};

const routes = require('./auth.routes');
const app = express();
app.use(express.json());
app.use('/api/auth', routes);
app.use((err, req, res, _next) => {
  res.status(err.status || 500).json({ success: false, message: err.message });
});

let server;
let base;

const tokenFor = (claims) => jwt.sign(claims, 'test-secret', { expiresIn: '7d' });
const SUPER = { adminId: 'super-1', email: 'owner@magombo.church', name: 'Owner', role: 'SUPER_ADMIN', mustChangePassword: false };
const STAFF = { adminId: 'staff-1', email: 'staff@magombo.church', name: 'Staff', role: 'ADMIN', mustChangePassword: false };
const PENDING = { adminId: 'adm-2', email: 'new@magombo.church', name: 'New', role: 'ADMIN', mustChangePassword: true };

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  state.admins = [];
  state.calls = {};
});

async function get(path, headers = {}) {
  const res = await fetch(base + path, { headers });
  return { status: res.status, body: await res.json() };
}
async function post(path, { headers = {}, body = {} } = {}) {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const auth = (claims) => ({ Authorization: `Bearer ${tokenFor(claims)}` });

// ---- bootstrap ----

test('bootstrap-status: needsSetup true when no accounts exist', async () => {
  const { status, body } = await get('/api/auth/bootstrap-status');
  assert.equal(status, 200);
  assert.equal(body.data.needsSetup, true);
});

test('bootstrap-status: needsSetup false once an account exists', async () => {
  state.admins.push({ id: 'x', email: 'a@b.c', role: 'SUPER_ADMIN' });
  const { body } = await get('/api/auth/bootstrap-status');
  assert.equal(body.data.needsSetup, false);
});

test('register: first run creates the SUPER_ADMIN and returns a session', async () => {
  const { status, body } = await post('/api/auth/register', {
    body: { name: 'Patrick', email: 'Patrick@Magombo.Church', password: 'secret123' },
  });
  assert.equal(status, 201);
  assert.equal(body.data.admin.role, 'SUPER_ADMIN');
  assert.equal(body.data.admin.mustChangePassword, false);
  assert.equal(body.data.admin.email, 'patrick@magombo.church'); // normalized
  assert.ok(!('passwordHash' in body.data.admin));
  // create args: hashed password, never the plaintext
  const created = state.calls.adminCreate.data;
  assert.equal(created.role, 'SUPER_ADMIN');
  assert.notEqual(created.passwordHash, 'secret123');
  assert.equal(await bcrypt.compare('secret123', created.passwordHash), true);
  // token carries the claims the API authorizes on
  const decoded = jwt.verify(body.data.token, 'test-secret');
  assert.equal(decoded.role, 'SUPER_ADMIN');
  assert.equal(decoded.mustChangePassword, false);
});

test('register: rejected once any account exists (never twice)', async () => {
  state.admins.push({ id: 'x', email: 'a@b.c', role: 'SUPER_ADMIN' });
  const { status, body } = await post('/api/auth/register', {
    body: { name: 'Evil', email: 'evil@x.com', password: 'secret123' },
  });
  assert.equal(status, 403);
  assert.ok(body.message.includes('Setup already completed'));
  assert.equal(state.calls.adminCreate, undefined);
});

test('register: validates name, email and password length', async () => {
  let r = await post('/api/auth/register', { body: { name: '', email: 'a@b.c', password: 'secret123' } });
  assert.equal(r.status, 400);
  r = await post('/api/auth/register', { body: { name: 'A', email: 'not-an-email', password: 'secret123' } });
  assert.equal(r.status, 400);
  r = await post('/api/auth/register', { body: { name: 'A', email: 'a@b.c', password: 'short' } });
  assert.equal(r.status, 400);
  assert.equal(state.admins.length, 0);
});

// ---- login ----

test('login: wrong password is 401, right password returns role + flags', async () => {
  const passwordHash = await bcrypt.hash('secret123', 10);
  state.admins.push({ id: 'adm-1', email: 'owner@magombo.church', name: 'Owner', role: 'SUPER_ADMIN', mustChangePassword: false, passwordHash });

  let r = await post('/api/auth/login', { body: { email: 'owner@magombo.church', password: 'wrong-pass' } });
  assert.equal(r.status, 401);

  r = await post('/api/auth/login', { body: { email: 'owner@magombo.church', password: 'secret123' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.admin.role, 'SUPER_ADMIN');
  assert.equal(r.body.data.admin.mustChangePassword, false);
  assert.ok(!('passwordHash' in r.body.data.admin));
});

test('login: an invited account reports mustChangePassword=true', async () => {
  const passwordHash = await bcrypt.hash('Mag-ab12cd34ef', 10);
  state.admins.push({ id: 'adm-2', email: 'new@magombo.church', name: 'New', role: 'ADMIN', mustChangePassword: true, passwordHash });
  const { status, body } = await post('/api/auth/login', {
    body: { email: 'new@magombo.church', password: 'Mag-ab12cd34ef' },
  });
  assert.equal(status, 200);
  assert.equal(body.data.admin.mustChangePassword, true);
  assert.equal(jwt.verify(body.data.token, 'test-secret').mustChangePassword, true);
});

// ---- forced change ----

test('change-password: blocked for every other endpoint until changed', async () => {
  const { status, body } = await get('/api/auth/admins', auth(PENDING));
  assert.equal(status, 403);
  assert.equal(body.code, 'PASSWORD_CHANGE_REQUIRED');
});

test('change-password: wrong current password 401, short new password 400', async () => {
  const passwordHash = await bcrypt.hash('Mag-ab12cd34ef', 10);
  state.admins.push({ id: 'adm-2', email: 'new@magombo.church', name: 'New', role: 'ADMIN', mustChangePassword: true, passwordHash });

  let r = await post('/api/auth/change-password', {
    headers: auth(PENDING),
    body: { currentPassword: 'nope-nope', newPassword: 'brandnew123' },
  });
  assert.equal(r.status, 401);

  r = await post('/api/auth/change-password', {
    headers: auth(PENDING),
    body: { currentPassword: 'Mag-ab12cd34ef', newPassword: 'short' },
  });
  assert.equal(r.status, 400);
});

test('change-password: succeeds with the temp password and re-issues a clean token', async () => {
  const passwordHash = await bcrypt.hash('Mag-ab12cd34ef', 10);
  state.admins.push({ id: 'adm-2', email: 'new@magombo.church', name: 'New', role: 'ADMIN', mustChangePassword: true, passwordHash });

  const { status, body } = await post('/api/auth/change-password', {
    headers: auth(PENDING),
    body: { currentPassword: 'Mag-ab12cd34ef', newPassword: 'brandnew123' },
  });
  assert.equal(status, 200);
  assert.equal(body.data.admin.mustChangePassword, false);
  assert.equal(state.calls.adminUpdate.data.mustChangePassword, false);
  assert.notEqual(state.calls.adminUpdate.data.passwordHash, 'brandnew123');
  // fresh token no longer carries the flag -> full portal access
  const decoded = jwt.verify(body.data.token, 'test-secret');
  assert.equal(decoded.mustChangePassword, false);
  // and login with the NEW password works
  const login = await post('/api/auth/login', {
    body: { email: 'new@magombo.church', password: 'brandnew123' },
  });
  assert.equal(login.status, 200);
});

test('change-password: requires a valid token', async () => {
  const { status } = await post('/api/auth/change-password', {
    headers: { Authorization: 'Bearer not-a-jwt' },
    body: { currentPassword: 'a', newPassword: 'b' },
  });
  assert.equal(status, 401);
});

// ---- super-admin management ----

test('admins list: super admin only, never leaks the hash', async () => {
  state.admins.push({ id: 'super-1', email: 'owner@magombo.church', name: 'Owner', role: 'SUPER_ADMIN', mustChangePassword: false, passwordHash: 'HASH', createdAt: 't' });

  let r = await get('/api/auth/admins');
  assert.equal(r.status, 401);

  r = await get('/api/auth/admins', auth(STAFF));
  assert.equal(r.status, 403);
  assert.ok(r.body.message.includes('Super admin'));

  r = await get('/api/auth/admins', auth(SUPER));
  assert.equal(r.status, 200);
  assert.equal(r.body.data.length, 1);
  assert.ok(!JSON.stringify(r.body).includes('HASH'));
  assert.ok(!JSON.stringify(r.body).includes('passwordHash'));
});

test('invite: super admin creates a temp-password account', async () => {
  const { status, body } = await post('/api/auth/admins', {
    headers: auth(SUPER),
    body: { name: 'Deacon Jane', email: 'Jane@Magombo.Church' },
  });
  assert.equal(status, 201);
  assert.equal(body.data.admin.role, 'ADMIN');
  assert.equal(body.data.admin.mustChangePassword, true);
  assert.equal(body.data.admin.email, 'jane@magombo.church');
  assert.ok(body.data.tempPassword.startsWith('Mag-'));
  assert.ok(body.data.loginUrl.includes('/login?email=jane%40magombo.church'));
  assert.ok(body.data.loginUrl.includes('magombo-app.vercel.app'));
  assert.equal(body.data.emailSent, false); // no SMTP configured -> dashboard delivery
  // stored as a hash, with the forced-change flag and the inviter recorded
  const created = state.calls.adminCreate.data;
  assert.notEqual(created.passwordHash, body.data.tempPassword);
  assert.equal(await bcrypt.compare(body.data.tempPassword, created.passwordHash), true);
  assert.equal(created.mustChangePassword, true);
  assert.equal(created.invitedBy, 'super-1');
  // the temp password actually logs in and demands the change
  const login = await post('/api/auth/login', {
    body: { email: 'jane@magombo.church', password: body.data.tempPassword },
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.data.admin.mustChangePassword, true);
});

test('invite: staff admins cannot invite; duplicates conflict; validation applies', async () => {
  let r = await post('/api/auth/admins', { headers: auth(STAFF), body: { name: 'X', email: 'x@y.z' } });
  assert.equal(r.status, 403);

  state.admins.push({ id: 'adm-9', email: 'taken@magombo.church', name: 'Taken', role: 'ADMIN', mustChangePassword: false, passwordHash: 'h' });
  r = await post('/api/auth/admins', { headers: auth(SUPER), body: { name: 'Dup', email: 'taken@magombo.church' } });
  assert.equal(r.status, 409);

  r = await post('/api/auth/admins', { headers: auth(SUPER), body: { name: '', email: 'ok@magombo.church' } });
  assert.equal(r.status, 400);
  r = await post('/api/auth/admins', { headers: auth(SUPER), body: { name: 'Ok', email: 'bad-email' } });
  assert.equal(r.status, 400);
});

// ---- Brevo email delivery ----

test('invite: sends the invite through Brevo when configured', async () => {
  process.env.BREVO_API_KEY = 'test-key';
  process.env.BREVO_SENDER_NAME = 'Magombo Test';
  process.env.BREVO_SENDER_EMAIL = 'sender@magombo.church';
  const calls = [];
  global.fetch = async (url, opts) => {
    if (String(url).includes('api.brevo.com')) {
      calls.push({ url: String(url), opts });
      return new Response(JSON.stringify({ messageId: 'x' }), { status: 201 });
    }
    return realFetch(url, opts);
  };
  try {
    const { status, body } = await post('/api/auth/admins', {
      headers: auth(SUPER),
      body: { name: 'Jane', email: 'jane@magombo.church' },
    });
    assert.equal(status, 201);
    assert.equal(body.data.emailSent, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(calls[0].opts.headers['api-key'], 'test-key');
    const payload = JSON.parse(calls[0].opts.body);
    assert.deepEqual(payload.sender, { name: 'Magombo Test', email: 'sender@magombo.church' });
    assert.equal(payload.to[0].email, 'jane@magombo.church');
    assert.ok(payload.subject.includes('Magombo portal'));
    assert.ok(payload.textContent.includes(body.data.tempPassword));
    assert.ok(payload.textContent.includes(body.data.loginUrl));
    assert.ok(payload.htmlContent.includes(body.data.tempPassword));
    // the email still carries the temp password the response shows
    assert.ok(body.data.tempPassword.startsWith('Mag-'));
  } finally {
    delete process.env.BREVO_API_KEY;
    delete process.env.BREVO_SENDER_NAME;
    delete process.env.BREVO_SENDER_EMAIL;
    global.fetch = realFetch;
  }
});

test('invite: Brevo failure keeps the invite usable from the dashboard', async () => {
  process.env.BREVO_API_KEY = 'test-key';
  global.fetch = async (url, opts) =>
    String(url).includes('api.brevo.com')
      ? new Response('rate limited', { status: 429 })
      : realFetch(url, opts);
  try {
    const { status, body } = await post('/api/auth/admins', {
      headers: auth(SUPER),
      body: { name: 'John', email: 'john@magombo.church' },
    });
    assert.equal(status, 201); // invite itself must not fail
    assert.equal(body.data.emailSent, false);
    assert.ok(body.data.tempPassword); // super admin can still forward it
    assert.ok(body.data.loginUrl.includes('john%40magombo.church'));
  } finally {
    delete process.env.BREVO_API_KEY;
    global.fetch = realFetch;
  }
});

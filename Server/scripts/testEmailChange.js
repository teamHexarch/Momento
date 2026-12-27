// Changing an account's email (audit BE-01): the confirm link sent to the new address only works from a browser signed
// in to the account that asked. Otherwise a stranger could move their own account onto someone else's address by having
// that person (or a mail scanner) open the link. Local only: an in-memory database, and emails are printed, not sent.
// Usage (from Server/): node scripts/testEmailChange.js
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const mongo = await MongoMemoryServer.create();
Object.assign(process.env, { NODE_ENV: 'test', S3_BUCKET: '', MONGODB_URI: mongo.getUri(), JWT_SECRET: 'test-only-isolated-email-change',
  PUBLIC_URL: 'http://localhost:4000', FRONTEND_URL: 'http://localhost:3000' });
await mongoose.connect(process.env.MONGODB_URI);
const { app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { issueToken } = await import('../src/services/emailTokenService.js');
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = 'http://127.0.0.1:' + server.address().port;
let failed = 0;
const check = async (name, fn) => {
  try { await fn(); console.log(`  ok   ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
};

const password = 'test-email-change-123';
const mk = (email, extra) => User.create({ name: 'Test', email, passwordHash: bcrypt.hashSync(password, 4), emailVerified: true, ...extra });
const login = async (email) => {
  const r = await fetch(origin + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie').split(';')[0];
};
const open = async (path, cookie = '') => {
  const r = await fetch(origin + path, { headers: { cookie }, redirect: 'manual' });
  assert.equal(r.status, 303);
  return r.headers.get('location');
};
const emailOf = async (user) => (await User.findById(user._id)).email;
const link = (user, newEmail) => issueToken(user, 'email', 60, { newEmail });

const asker = await mk('asker@example.invalid'), other = await mk('other@example.invalid');

console.log('Email change: the confirm link needs the account that asked');
await check('signed out: nothing changes, and it leads to logging in with the link kept', async () => {
  const token = await link(asker, 'stranger@example.invalid');
  assert.equal(await open('/api/auth/email/confirm?token=' + token), 'http://localhost:3000/?login=1&verify=' + token);
  assert.equal(await emailOf(asker), 'asker@example.invalid');
});
await check('signed in to another account: nothing changes', async () => {
  const token = await link(asker, 'stranger@example.invalid');
  assert.equal(await open('/api/auth/email/confirm?token=' + token, await login('other@example.invalid')), 'http://localhost:3000/?verified=other');
  assert.equal(await emailOf(asker), 'asker@example.invalid');
  assert.equal(await emailOf(other), 'other@example.invalid');
});
await check('opened signed out, then logged in: the website’s follow-up link finishes the change', async () => {
  const token = await link(asker, 'moved@example.invalid');
  await open('/api/auth/email/confirm?token=' + token);
  const cookie = await login('asker@example.invalid');
  assert.equal(await open('/api/auth/verify-email?token=' + token, cookie), 'http://localhost:3000/?login=1&email=changed');
  assert.equal(await emailOf(asker), 'moved@example.invalid');
  const me = await (await fetch(origin + '/api/auth/me', { headers: { cookie } })).json();
  assert.equal(me.user ?? null, null, 'every device is logged out');
});
await check('signed in to the account: works once', async () => {
  const token = await link(asker, 'moved-again@example.invalid');
  assert.equal(await open('/api/auth/email/confirm?token=' + token, await login('moved@example.invalid')), 'http://localhost:3000/?login=1&email=changed');
  assert.equal(await emailOf(asker), 'moved-again@example.invalid');
  assert.equal(await open('/api/auth/email/confirm?token=' + token, await login('moved-again@example.invalid')), 'http://localhost:3000/?login=1&email=invalid');
});
await check('an address that got an account meanwhile is not taken over', async () => {
  const token = await link(asker, 'other@example.invalid');
  assert.equal(await open('/api/auth/email/confirm?token=' + token, await login('moved-again@example.invalid')), 'http://localhost:3000/?login=1&email=taken');
  assert.equal(await emailOf(asker), 'moved-again@example.invalid');
});
await check('confirming a sign-up address still works as before', async () => {
  const fresh = await mk('fresh@example.invalid', { emailVerified: false });
  const token = await issueToken(fresh, 'verify', 60);
  assert.equal(await open('/api/auth/verify-email?token=' + token), 'http://localhost:3000/?login=1&verify=' + token);
  assert.equal(await open('/api/auth/verify-email?token=not-a-real-link-not-a-real-link'), 'http://localhost:3000/?verified=invalid');
});

server.close();
await mongoose.disconnect();
await mongo.stop();
if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll email change checks passed.');
process.exit(0);

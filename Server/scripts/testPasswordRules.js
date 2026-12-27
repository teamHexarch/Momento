// Passwords (audit BE-05, 06, 08, 09): common or too long ones are refused, wrong ones are counted when signed in too, and
// a stranger can't use up someone else's sign-up emails or login tries from one place. Local only: an in-memory database,
// the captcha answered by a stand-in, and emails printed, not sent.
// Usage (from Server/): node scripts/testPasswordRules.js
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
const realFetch = globalThis.fetch;

const mongo = await MongoMemoryServer.create();
Object.assign(process.env, { NODE_ENV: 'test', S3_BUCKET: '', MONGODB_URI: mongo.getUri(), JWT_SECRET: 'test-only-isolated-passwords',
  RECAPTCHA_SITE_KEY: 'test-site', RECAPTCHA_SECRET_KEY: 'test-captcha' });
await mongoose.connect(process.env.MONGODB_URI);
const { app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { startSignup } = await import('../src/services/signupService.js');
const { countTry, clearTries } = await import('../src/services/loginGuard.js');
const { issueToken } = await import('../src/services/emailTokenService.js');
const { RateCount } = await import('../src/models/RateCount.js');
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = 'http://127.0.0.1:' + server.address().port;
let failed = 0;
const check = async (name, fn) => {
  try { await fn(); console.log(`  ok   ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
};
const password = 'violet-harbour-93-kettle';
const mk = (email, extra) => User.create({ name: 'Test', email, passwordHash: bcrypt.hashSync(password, 4), emailVerified: true, ...extra });
const send = async (method, path, body, headers = {}) => {
  const r = await realFetch(origin + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(body && { body: JSON.stringify(body) }) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], body: await r.json().catch(() => null) };
};
const login = async (email, pw = password) => (await send('POST', '/api/auth/login', { email, password: pw })).cookie;

// Google's captcha check is answered here; anything else outside this machine is refused
globalThis.fetch = async (url) => {
  if (String(url).startsWith('https://www.google.com/recaptcha/')) return new Response(JSON.stringify({ success: true, hostname: 'localhost' }));
  throw new Error('no outside requests in this test');
};
const refusal = async (promise) => promise.then(() => null, (e) => e);
const noLimits = () => RateCount.deleteMany({});
let n = 0;
const signup = async (pw) => { await noLimits(); return send('POST', '/api/auth/signup', { name: 'New Person', email: `new${++n}@example.invalid`, password: pw, acceptTerms: true, codeStep: true, captchaToken: 'x', birthDate: '1990-01-01' }); };

console.log('New passwords');
for (const pw of ['password', 'Password123', 'P@ssw0rd!', 'qwertyuiop', 'iloveyou2024', '12345678', '11111111', '87654321', 'abcd1234', '1q2w3e4r5t', 'football1!', 'momento2026', 'sunshine99', 'abcabcabc', '19900101']) {
  await check(`"${pw}" is too common to sign up with`, async () => { const r = await signup(pw); assert.deepEqual([r.status, r.body.code], [400, 'common-password']); });
}
for (const pw of [password, 'correct horse battery staple', 'Tr0mbone-lagoon', '海邊散步的下午茶時間', '739204618853']) {
  await check(`"${pw}" is fine`, async () => assert.equal((await signup(pw)).status, 202));
}
await check('72 bytes is fine, 73 is refused (bcrypt would ignore the rest)', async () => {
  const base = 'kettle-violet-harbour-'.repeat(4);
  assert.equal((await signup(base.slice(0, 72))).status, 202);
  assert.deepEqual([(await signup(base.slice(0, 73))).status], [400]);
  assert.equal((await signup('海邊散步'.repeat(7))).status, 400, 'counted in bytes, not letters');
});
await check('a reset follows the same rules, and a refused password doesn’t use up the link', async () => {
  const u = await mk('reset@example.invalid'), token = await issueToken(u, 'reset', 15);
  assert.equal((await send('POST', '/api/auth/password/reset', { token, password: 'password123' })).body.code, 'common-password');
  assert.equal((await send('POST', '/api/auth/password/reset', { token, password: 'kettle-violet-harbour-'.repeat(4) })).status, 400);
  assert.equal((await send('POST', '/api/auth/password/reset', { token, password: 'orchid-93-lantern-bay' })).status, 200);
});
await check('someone whose old password is longer than 72 bytes, or common, can still log in', async () => {
  const long = 'kettle-violet-harbour-'.repeat(4);
  await mk('long@example.invalid', { passwordHash: bcrypt.hashSync(long, 4) });
  await mk('common@example.invalid', { passwordHash: bcrypt.hashSync('password123', 4) });
  assert.ok(await login('long@example.invalid', long));
  assert.ok(await login('common@example.invalid', 'password123'));
});

console.log('Wrong passwords when signed in');
await check('deleting an account: the sixth try is refused, even with the right password', async () => {
  await noLimits();
  const u = await mk('delete@example.invalid'), cookie = await login(u.email);
  for (let i = 0; i < 5; i++) assert.equal((await send('DELETE', '/api/auth/me', { password: 'wrong' }, { cookie })).status, 401);
  const r = await send('DELETE', '/api/auth/me', { password }, { cookie });
  assert.deepEqual([r.status, r.body.code], [429, 'locked']);
  assert.ok(await User.exists({ _id: u._id }));
});
await check('counted for the account, so changing the email or password counts too', async () => {
  await noLimits();
  const u = await mk('steps@example.invalid'), cookie = await login(u.email);
  for (let i = 0; i < 2; i++) await send('POST', '/api/auth/email', { email: 'x@example.invalid', password: 'wrong' }, { cookie });
  for (let i = 0; i < 2; i++) await send('POST', '/api/auth/password/code', { currentPassword: 'wrong' }, { cookie });
  await send('DELETE', '/api/auth/me', { password: 'wrong' }, { cookie });
  assert.equal((await send('DELETE', '/api/auth/me', { password }, { cookie })).status, 429);
});
await check('it doesn’t stop the owner logging in, and a right password starts the count again', async () => {
  assert.ok(await login('steps@example.invalid'));
  await noLimits();
  const u = await mk('again@example.invalid'), cookie = await login(u.email);
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 4; i++) assert.equal((await send('POST', '/api/auth/email', { email: 'x@example.invalid', password: 'wrong' }, { cookie })).status, 401);
    await RateCount.deleteMany({ _id: /^email:/ });   // (the separate limit on emails sent)
    assert.equal((await send('POST', '/api/auth/email', { email: 'x@example.invalid', password }, { cookie })).status, 200);
  }
});

console.log('One place can’t use up someone else’s limits');
const start = (email, ip) => refusal(startSignup({ email, name: 'X', password, age: null, accepted: {}, ip }));
await check('sign-up emails: one address stops at 3 an hour, and the owner can still sign up', async () => {
  await noLimits();
  for (let i = 0; i < 3; i++) assert.equal(await start('victim@example.invalid', '203.0.113.7'), null);
  for (let i = 0; i < 9; i++) assert.equal((await start('victim@example.invalid', '203.0.113.7'))?.code, 'signup-emails');
  assert.equal(await start('victim@example.invalid', '198.51.100.9'), null);
});
await check('sign-up emails: still 5 an hour to one address from everywhere', async () => {
  await noLimits();
  const from = ['203.0.113.1', '203.0.113.2', '203.0.113.3', '203.0.113.4', '203.0.113.5', '203.0.113.6'];
  const answers = [];
  for (const ip of from) answers.push((await start('many@example.invalid', ip))?.code ?? null);
  assert.deepEqual(answers, [null, null, null, null, null, 'signup-emails']);
});
await check('logging in: where the owner has logged in before keeps working while strangers guess from elsewhere', async () => {
  await noLimits();
  const email = 'owner@example.invalid', home = '198.51.100.20';
  await (await countTry(email, home)).right();
  for (let i = 0; i < 40; i++) await refusal(countTry(email, `203.0.113.${1 + Math.floor(i / 5)}`));
  assert.equal((await refusal(countTry(email, '203.0.113.99')))?.code, 'locked', 'a new place is stopped');
  assert.equal(await refusal(countTry(email, home)), null);
});
await check('logging in: the known place still gets only 5 wrong tries', async () => {
  const email = 'owner@example.invalid', home = '198.51.100.20';
  for (let i = 0; i < 4; i++) await countTry(email, home);
  assert.equal((await refusal(countTry(email, home)))?.code, 'locked');
  await clearTries(email);
  assert.equal(await refusal(countTry(email, home)), null);
});

server.close();
await mongoose.disconnect();
await mongo.stop();
if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll password checks passed.');
process.exit(0);

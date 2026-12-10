// "Continue with Google" in the phone app (controllers/authController.js, googleApp*): the browser trip to Google,
// the one-time ticket back to the app, and signing in with it. Google itself is a stand-in here. Local only.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { OAuth2Client } from 'google-auth-library';

const mongo = await MongoMemoryServer.create();
Object.assign(process.env, { NODE_ENV: 'test', S3_BUCKET: '', MONGODB_URI: mongo.getUri(), JWT_SECRET: 'test-only-isolated-google-app',
  PUBLIC_URL: 'http://localhost:4000', FRONTEND_URL: 'http://localhost:3000', GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'test-secret', REQUIRE_AGE: 'on' });
await mongoose.connect(process.env.MONGODB_URI);

const swaps = [];
// Google's side: each code stands for one person
const people = {
  'code-new': { sub: 'g-new', email: 'New.Person@example.invalid', email_verified: true, name: 'New Person', picture: 'https://lh3.googleusercontent.com/a/new' },
  'code-old': { sub: 'g-old', email: 'old@example.invalid', email_verified: true, name: 'Old Person' },
};
OAuth2Client.prototype.getToken = async function (code) {
  if (!people[code]) throw new Error('invalid_grant');
  // the website's popup code is swapped with 'postmessage', the app's with its own redirect address
  assert.ok(['postmessage', 'http://localhost:4000/api/auth/google/app/callback'].includes(this.redirectUri), this.redirectUri);
  swaps.push(this.redirectUri);
  return { tokens: { id_token: 'id:' + code } };
};
OAuth2Client.prototype.verifyIdToken = async function ({ idToken, audience }) {
  assert.equal(audience, process.env.GOOGLE_CLIENT_ID);
  const p = people[idToken.slice(3)];
  return { getPayload: () => p };
};

const { app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { GoogleAppTicket } = await import('../src/models/GoogleAppTicket.js');
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = 'http://127.0.0.1:' + server.address().port;
const get = (url) => fetch(origin + url, { redirect: 'manual' });
const post = async (url, body) => {
  const r = await fetch(origin + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null), cookie: r.headers.get('set-cookie') };
};
// What the app does: a random secret, and its SHA-256 as the challenge
const pair = () => { const verifier = crypto.randomBytes(32).toString('base64url'); return { verifier, challenge: crypto.createHash('sha256').update(verifier).digest('base64url') }; };
// Start, then Google sends the browser back with `code`; returns where the app is opened
async function trip(challenge, code, tamper) {
  const start = await get('/api/auth/google/app/start?challenge=' + challenge);
  assert.equal(start.status, 302);
  const google = new URL(start.headers.get('location'));
  assert.equal(google.host, 'accounts.google.com');
  assert.equal(google.searchParams.get('redirect_uri'), 'http://localhost:4000/api/auth/google/app/callback');
  assert.equal(google.searchParams.get('client_id'), process.env.GOOGLE_CLIENT_ID);
  let state = google.searchParams.get('state');
  if (tamper) state = tamper(state);
  const back = await get(`/api/auth/google/app/callback?${new URLSearchParams(code ? { state, code } : { state, error: 'access_denied' })}`);
  assert.equal(back.status, 302);
  return new URL(back.headers.get('location'));
}

try {
  // ---- The start only takes a proper challenge ----
  assert.equal((await get('/api/auth/google/app/start')).status, 400);
  assert.equal((await get('/api/auth/google/app/start?challenge=short')).status, 400);

  // ---- Cancelled at Google, a bad code, a forged or swapped state: the app hears so, and no ticket is made ----
  const a = pair();
  assert.equal(String(await trip(a.challenge, null)), 'momento://google?error=cancelled');
  assert.equal(String(await trip(a.challenge, 'code-wrong')), 'momento://google?error=failed');
  const other = pair();
  assert.equal(String(await trip(a.challenge, 'code-new', (s) => other.challenge + s.slice(43))), 'momento://google?error=failed', 'a state for another challenge');
  assert.equal(String(await trip(a.challenge, 'code-new', (s) => s.slice(0, -2) + 'xx')), 'momento://google?error=failed', 'a forged signature');
  assert.equal(await GoogleAppTicket.countDocuments(), 0);

  // ---- A new person: the ticket comes back to the app; the date of birth is asked for, then the account is made ----
  const back = await trip(a.challenge, 'code-new');
  assert.equal(back.protocol + '//' + back.host, 'momento://google');
  const ticket = back.searchParams.get('ticket');
  assert.match(ticket, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await GoogleAppTicket.countDocuments({ ticketHash: ticket }), 0, 'only a hash of the ticket is kept');

  // the ticket alone, or with someone else's secret, is no use
  assert.equal((await post('/api/auth/google/app', { ticket })).status, 401);
  assert.equal((await post('/api/auth/google/app', { ticket, verifier: other.verifier })).body.code, 'google-expired');

  const terms = { acceptTerms: true };
  const noAge = await post('/api/auth/google/app', { ticket, verifier: a.verifier, ...terms });
  assert.deepEqual([noAge.status, noAge.body.code], [400, 'age-required']);
  assert.equal(await User.countDocuments(), 0);
  const young = await post('/api/auth/google/app', { ticket, verifier: a.verifier, ...terms, birthDate: '2020-01-01' });
  assert.deepEqual([young.status, young.body.code], [403, 'too-young']);
  const made = await post('/api/auth/google/app', { ticket, verifier: a.verifier, ...terms, birthDate: '1990-05-04' });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  assert.match(made.cookie, /momento_session=/, 'signed in');
  const user = await User.findOne({ email: 'new.person@example.invalid' });
  assert.deepEqual([user.googleId, user.name, user.emailVerified], ['g-new', 'New Person', true]);
  assert.equal((await post('/api/auth/google/app', { ticket, verifier: a.verifier, ...terms, birthDate: '1990-05-04' })).status, 401, 'a ticket works once');

  // ---- Someone with an account: straight in, no date of birth ----
  await User.create({ name: 'Old', email: 'old@example.invalid', emailVerified: true, googleId: 'g-old', birthDate: new Date('1980-01-01') });
  const b = pair();
  const t2 = (await trip(b.challenge, 'code-old')).searchParams.get('ticket');
  const inAgain = await post('/api/auth/google/app', { ticket: t2, verifier: b.verifier });
  assert.equal(inAgain.status, 200, JSON.stringify(inAgain.body));
  assert.equal(inAgain.body.user.email, 'old@example.invalid');

  // ---- Five wrong secrets end a ticket ----
  const c = pair();
  const t3 = (await trip(c.challenge, 'code-old')).searchParams.get('ticket');
  for (let i = 0; i < 5; i++) assert.equal((await post('/api/auth/google/app', { ticket: t3, verifier: pair().verifier })).status, 401);
  assert.equal((await post('/api/auth/google/app', { ticket: t3, verifier: c.verifier })).status, 401, 'gone after five misses');

  // ---- An old ticket is refused ----
  const d = pair();
  const t4 = (await trip(d.challenge, 'code-old')).searchParams.get('ticket');
  await GoogleAppTicket.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
  assert.equal((await post('/api/auth/google/app', { ticket: t4, verifier: d.verifier })).status, 401);

  // ---- The website's Google sign-in is unchanged: POST /api/auth/google with the popup's code ----
  swaps.length = 0;
  const site = await post('/api/auth/google', { code: 'code-old' });
  assert.equal(site.status, 200, JSON.stringify(site.body));
  assert.equal(site.body.user.email, 'old@example.invalid');
  assert.match(site.cookie, /momento_session=/);
  assert.deepEqual(swaps, ['postmessage'], 'the website still swaps with postmessage');
  const siteNew = await post('/api/auth/google', { code: 'code-new', acceptTerms: true });
  assert.equal(siteNew.status, 200, 'an existing Google account (made above) signs in from the site too');
  assert.equal((await post('/api/auth/google', {})).status, 400);
  assert.equal((await fetch(origin + '/api/config').then((r) => r.json())).googleClientId, process.env.GOOGLE_CLIENT_ID);

  console.log('Google sign-in for the app: all checks passed');
} finally {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
}
process.exit(0);

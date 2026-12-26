// A street address is only for people who joined (audit L5, BE-02): the public events list and the code preview leave
// out a "place" that is an address, whether the form took it from the venue's address or from its name (an address
// search gives "13 Example Road" as the name). Local only: an in-memory database.
// Usage (from Server/): node scripts/testPublicPlace.js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const mongo = await MongoMemoryServer.create();
Object.assign(process.env, { NODE_ENV: 'test', S3_BUCKET: '', MONGODB_URI: mongo.getUri(), JWT_SECRET: 'test-only-isolated-public-place' });
await mongoose.connect(process.env.MONGODB_URI);
const { app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Album } = await import('../src/models/Album.js');
const { Membership } = await import('../src/models/Membership.js');
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = 'http://127.0.0.1:' + server.address().port;
let failed = 0;
const check = async (name, fn) => {
  try { await fn(); console.log(`  ok   ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
};

const password = 'test-public-place-123';
const mk = (email) => User.create({ name: 'Test', email, passwordHash: bcrypt.hashSync(password, 4), emailVerified: true });
const host = await mk('host@example.invalid'), guest = await mk('guest@example.invalid');
const spot = { lat: -37.82, lng: 144.9493 };
const LONG = '1234 Somewhere Rather Long Example Boulevard, Exampleton North, Victoria, Australia';
const CASES = [
  // [place, venue address, what a stranger sees]
  ['Kew Gardens', 'Richmond, London', 'Kew Gardens'],
  ['Studio 54', '254 Example Street, New York', 'Studio 54'],
  ['Example Lane, Fitzroy', 'Example Lane, Fitzroy', ''],
  [LONG.slice(0, 60), LONG, ''],
  ['13 Example Road', 'Fitzroy, Melbourne, Australia', ''],
  ['Unit 4/13a Example Road', 'Fitzroy, Melbourne', ''],
  ['221B Example Street', '', ''],
  ['Unit 4, 13 Example Road', '', ''],
  ['The Example Hall, 12 Example Road', 'Fitzroy, Melbourne', ''],
  ['Beispielstraße 12', 'Beispielstraße 12, 10115 Berlin', ''],
  ['example lane,  fitzroy', 'Example Lane, Fitzroy', ''],
];
const albums = [];
for (const [place, address] of CASES) {
  const album = await Album.create({ name: 'Event ' + albums.length, date: '2026-12-17', code: crypto.randomBytes(4).toString('hex').slice(0, 7).toUpperCase(),
    host: host._id, kind: 'event', visibility: 'public', startsAt: new Date(Date.now() - 3600000), endsAt: new Date(Date.now() + 3600000),
    zone: { ...spot, radiusM: 5000 }, place, venue: { address } });
  await Membership.create({ album: album._id, user: guest._id, role: 'guest' });
  albums.push(album);
}
const login = await fetch(origin + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'guest@example.invalid', password }) });
const cookie = login.headers.get('set-cookie').split(';')[0];
const nearby = async (headers = {}) => {
  const r = await fetch(`${origin}/api/events/nearby?lat=${spot.lat}&lng=${spot.lng}&radius=5000`, { headers });
  assert.equal(r.status, 200);
  return new Map((await r.json()).events.map((e) => [e.id, e]));
};
const preview = async (album, headers = {}) => {
  const r = await fetch(`${origin}/api/albums/preview/${album.code}`, { headers });
  assert.equal(r.status, 200);
  return (await r.json()).album;
};

console.log('Public place: no street address before joining');
const seen = await nearby(), joined = await nearby({ cookie });
for (const [i, [place, address, stranger]] of CASES.entries()) {
  await check(`events list, stranger: "${place}" shows as "${stranger}"`, async () => {
    assert.equal(seen.get(albums[i].id).place, stranger);
    assert.equal(seen.get(albums[i].id).venue, undefined);
  });
  await check(`events list, guest: "${place}" in full`, async () => {
    assert.equal(joined.get(albums[i].id).place, place);
    assert.equal(joined.get(albums[i].id).venue?.address, address || undefined);
  });
  await check(`code preview, stranger: "${place}" shows as "${stranger}"`, async () => assert.equal((await preview(albums[i])).place, stranger));
}
await check('code preview, guest: the address in full', async () => assert.equal((await preview(albums[4], { cookie })).place, '13 Example Road'));

server.close();
await mongoose.disconnect();
await mongo.stop();
if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll public place checks passed.');
process.exit(0);

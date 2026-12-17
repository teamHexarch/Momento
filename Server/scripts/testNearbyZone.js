// The nearby scan's rule (Audit #2, Issue 4): a public event is listed only when its venue is within the distance
// picked AND the person is inside the event's own zone.
// Usage (from Server/): node scripts/testNearbyZone.js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongo.getUri('momento');
process.env.JWT_SECRET ||= crypto.randomBytes(48).toString('base64');
process.env.NODE_ENV = 'test';
const { connectDb } = await import('../src/config/database.js');
const { app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Album } = await import('../src/models/Album.js');
const { isDiscoverable } = await import('../src/controllers/eventController.js');
await connectDb();

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let failed = 0;
const check = async (name, fn) => {
  try { await fn(); console.log(`  ok   ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
};

// The venue, and people due north of it: 0.009° of latitude is about 1 km
const venue = { lat: -37.8200, lng: 144.9493 };
const north = (km) => ({ lat: venue.lat + km * 0.009, lng: venue.lng });
const host = await User.create({ email: 'host@example.test', name: 'Hana Host', emailVerified: true });
const now = Date.now();
const event = (name, radiusM, extra = {}) => Album.create({
  name, date: '2026-12-17', code: `Z${crypto.randomBytes(4).toString('hex').toUpperCase()}`, host: host._id, kind: 'event',
  visibility: 'public', startsAt: new Date(now - 3600000), endsAt: new Date(now + 3600000), zone: { ...venue, radiusM }, ...extra,
});
await event('Two km zone', 2000);
await event('Ten km zone', 10000);
await event('Invite only', 10000, { visibility: 'invite' });

const scan = async (at, radius) => {
  const r = await fetch(`${base}/api/events/nearby?lat=${at.lat}&lng=${at.lng}&radius=${radius}`);
  assert.equal(r.status, 200);
  return (await r.json()).events.map((e) => e.name).sort();
};

console.log('Nearby scan: venue within the scan and person inside the zone (Audit #2, Issue 4)');
await check('1 km away, 10 km scan: both events (inside both zones)', async () => {
  assert.deepEqual(await scan(north(1), 10000), ['Ten km zone', 'Two km zone']);
});
await check('5 km away, 10 km scan: only the 10 km zone event (outside the 2 km zone)', async () => {
  assert.deepEqual(await scan(north(5), 10000), ['Ten km zone']);
});
await check('5 km away, 2 km scan: nothing (the venue is outside the scan)', async () => {
  assert.deepEqual(await scan(north(5), 2000), []);
});
await check('1.5 km away, 1 km scan: nothing, even inside both zones', async () => {
  assert.deepEqual(await scan(north(1.5), 1000), []);
});
await check('listed events say they are inside their zone and in the scan', async () => {
  const r = await (await fetch(`${base}/api/events/nearby?lat=${north(1).lat}&lng=${north(1).lng}&radius=10000`)).json();
  assert.ok(r.events.every((e) => e.inside && e.inScan));
  assert.equal(r.scan.count, 2);
});
await check('invite-only events are never listed', async () => {
  assert.ok(!(await scan(north(0.1), 10000)).includes('Invite only'));
});
await check('isDiscoverable: needs both, and a zone', () => {
  assert.equal(isDiscoverable(1500, 10000, 2000), true);
  assert.equal(isDiscoverable(2500, 10000, 2000), false);
  assert.equal(isDiscoverable(2500, 2000, 10000), false);
  assert.equal(isDiscoverable(100, 1000, undefined), false);
  assert.equal(isDiscoverable(NaN, 1000, 1000), false);
});

server.close();
const mongoose = (await import('mongoose')).default;
await mongoose.disconnect();
await mongo.stop();
if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll nearby zone checks passed.');
process.exit(0);

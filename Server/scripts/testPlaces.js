// Place search (GET /api/places): answers in Photon's shape, trimmed, and keeps each place's OpenStreetMap ID as a
// place ID (Audit #2, BE#1). Photon is stood in for by a local server, so nothing goes out.
// Usage (from Server/): node scripts/testPlaces.js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';

// The stand-in for photon.komoot.io: what it answered for "Monash College", plus a place without an ID
let asked = 0, broken = false;
const photon = http.createServer((req, res) => {
  asked++;
  if (broken) { res.writeHead(503); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ type: 'FeatureCollection', features: [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [144.9493175, -37.8200046] }, properties: {
      osm_type: 'W', osm_id: 27462786, osm_key: 'building', name: 'Monash College', housenumber: '750', street: 'Collins Street',
      district: 'Docklands', city: 'Melbourne', state: 'Victoria', country: 'Australia', postcode: '3008', extent: [1, 2, 3, 4] } },
    { type: 'Feature', geometry: { type: 'Point', coordinates: [145.13, -37.91] }, properties: { name: 'No ID here', city: 'Clayton' } },
  ] }));
});
await new Promise((done) => photon.listen(0, '127.0.0.1', done));
process.env.PLACES_URL = `http://127.0.0.1:${photon.address().port}/api/`;

const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongo.getUri('momento');
process.env.JWT_SECRET ||= crypto.randomBytes(48).toString('base64');
process.env.NODE_ENV = 'test';
const { connectDb } = await import('../src/config/database.js');
const { app } = await import('../src/app.js');
const { placeIdOf } = await import('../src/routes/placeRoutes.js');
await connectDb();
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let failed = 0;
const check = async (name, fn) => {
  try { await fn(); console.log(`  ok   ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
};

console.log('Place search (Audit #2, BE#1)');
await check('a search gives name, address parts, position and the OpenStreetMap place ID', async () => {
  const r = await fetch(`${base}/api/places?q=Monash%20College`);
  assert.equal(r.status, 200);
  const { features } = await r.json();
  assert.equal(features.length, 2);
  const [monash, other] = features;
  assert.deepEqual(monash.geometry.coordinates, [144.9493175, -37.8200046]);
  assert.equal(monash.properties.name, 'Monash College');
  assert.equal(monash.properties.street, 'Collins Street');
  assert.equal(monash.properties.osm_type, 'W');
  assert.equal(monash.properties.osm_id, 27462786);
  assert.equal(monash.properties.placeId, 'osm:W27462786');
  assert.equal(monash.properties.postcode, undefined, 'still trimmed to what the pages read');
  assert.equal(other.properties.placeId, undefined, 'no ID when Photon gives none');
});
await check('the same search again is answered from memory', async () => {
  const before = asked;
  assert.equal((await fetch(`${base}/api/places?q=Monash%20College`)).status, 200);
  assert.equal(asked, before);
});
await check('Photon failing gives a plain 502, not an empty list', async () => {
  broken = true;
  const r = await fetch(`${base}/api/places?q=Somewhere%20else`);
  assert.equal(r.status, 502);
  assert.match((await r.json()).error, /unavailable/);
  broken = false;
});
await check('placeIdOf only accepts real OpenStreetMap IDs', () => {
  assert.equal(placeIdOf({ osm_type: 'N', osm_id: 123 }), 'osm:N123');
  assert.equal(placeIdOf({ osm_type: 'R', osm_id: '42' }), 'osm:R42');
  assert.equal(placeIdOf({ osm_type: 'X', osm_id: 1 }), '');
  assert.equal(placeIdOf({ osm_type: 'W', osm_id: '1; drop' }), '');
  assert.equal(placeIdOf({}), '');
});

server.close();
photon.close();
const mongoose = (await import('mongoose')).default;
await mongoose.disconnect();
await mongo.stop();
if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll place search checks passed.');
process.exit(0);

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeIdOf, toPlaces } from '../src/join/placeResults.ts';
import { photoOf } from '../src/notify/target.ts';

// Audit #2, Issue 1: what GET /api/places answers for "Monash College" (trimmed as placeRoutes.js does)
const monash = {
  properties: { placeId: 'osm:W27462786', osm_type: 'W', osm_id: 27462786, name: 'Monash College', housenumber: '750', street: 'Collins Street', district: 'Docklands', locality: 'Batman\'s Hill', city: 'Melbourne', state: 'VIC', country: 'Australia' },
  geometry: { coordinates: [144.9493175, -37.8200046] },
};

test('a place from the server becomes a venue with its name, full address and position', () => {
  assert.deepEqual(toPlaces([monash], 'Monash College'), [{
    name: 'Monash College', address: '750 Collins Street, Docklands, Melbourne, VIC, Australia',
    lat: -37.8200046, lng: 144.9493175, placeId: 'osm:W27462786',
  }]);
});

test('a place without a name is named by its street, and a town by itself', () => {
  const street = { properties: { housenumber: '1', street: 'Main Road', city: 'Clayton', country: 'Australia' }, geometry: { coordinates: [145, -37.9] } };
  const town = { properties: { name: 'Melbourne', city: 'Melbourne', state: 'Victoria', country: 'Australia' }, geometry: { coordinates: [144.96, -37.81] } };
  const [a, b] = toPlaces([street, town], 'x');
  assert.equal(a.name, '1 Main Road');
  assert.equal(a.address, 'Clayton, Australia');
  assert.equal(b.name, 'Melbourne');
  assert.equal(b.address, 'Victoria, Australia');
});

test('the place ID comes from the server, or from the OpenStreetMap fields Photon sends', () => {
  assert.equal(placeIdOf({ placeId: 'osm:N1' }), 'osm:N1');
  assert.equal(placeIdOf({ osm_type: 'R', osm_id: 42 }), 'osm:R42');
  assert.equal(placeIdOf({ osm_type: 'X', osm_id: 42 }), '');
  assert.equal(placeIdOf({ name: 'none' }), '');
});

test('places without a position are left out', () => {
  assert.deepEqual(toPlaces([{ properties: { name: 'Nowhere' } }, { properties: { name: 'Half' }, geometry: { coordinates: [1] } }], 'n'), []);
});

// Audit #2, Issue 5
test('a notification about one photo opens that photo', () => {
  assert.equal(photoOf({ type: 'reaction', albumId: 'a', photoId: 'p1' }), 'p1');
  assert.equal(photoOf({ type: 'photos', albumId: 'a', photoIds: ['p2'] }), 'p2');
});

test('a notification about several photos, or none, opens the album', () => {
  assert.equal(photoOf({ type: 'photos', albumId: 'a', photoIds: ['p1', 'p2'] }), undefined);
  assert.equal(photoOf({ type: 'joined', albumId: 'a' }), undefined);
});

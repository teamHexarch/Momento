import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromPhoton, photonUrl } from '../src/join/places.ts';

// Audit #2, Issue 5: the venue search's places, from Photon's answer (photon.komoot.io)
const monash = {
  geometry: { coordinates: [144.9493175, -37.8200046] as [number, number] },
  properties: { name: 'Monash College', housenumber: '750', street: 'Collins Street', locality: 'Batman’s Hill', district: 'Docklands', city: 'Melbourne', state: 'Victoria', country: 'Australia', osm_type: 'W', osm_id: 123 },
};

test('a place has its name, the full address on one line, and its position', () => {
  const [p] = fromPhoton({ features: [monash] });
  assert.equal(p.name, 'Monash College');
  assert.equal(p.address, '750 Collins Street, Docklands, Melbourne, Victoria, Australia');
  assert.equal(p.lat, -37.8200046);
  assert.equal(p.lng, 144.9493175);
  assert.equal(p.placeId, 'osm:W123');
});

test('a street or a town with no name of its own is named by itself, and no part comes twice', () => {
  const [street] = fromPhoton({ features: [{ geometry: { coordinates: [1, 2] }, properties: { housenumber: '5', street: 'Rua Augusta', city: 'Lisbon', country: 'Portugal' } }] });
  assert.equal(street.name, '5 Rua Augusta');
  assert.equal(street.address, 'Lisbon, Portugal');
  const [town] = fromPhoton({ features: [{ geometry: { coordinates: [1, 2] }, properties: { name: 'Melbourne', city: 'Melbourne', state: 'Victoria', country: 'Australia' } }] });
  assert.equal(town.address, 'Victoria, Australia');
});

test('the same place twice, or one with no position or name, is left out', () => {
  const list = fromPhoton({ features: [monash, monash, { properties: { name: 'Nowhere' } }, { geometry: { coordinates: [1, 2] }, properties: {} }] });
  assert.equal(list.length, 1);
  assert.deepEqual(fromPhoton(null), []);
  assert.deepEqual(fromPhoton({}), []);
});

test('the search asks only in a language Photon takes, near a rounded position', () => {
  const fr = new URL(photonUrl(' Monash College ', undefined, 'fr'));
  assert.equal(fr.searchParams.get('q'), 'Monash College');
  assert.equal(fr.searchParams.get('lang'), 'fr');
  assert.equal(fr.searchParams.get('lat'), null);
  const es = new URL(photonUrl('Monash', { lat: -37.81234, lng: 144.96321 }, 'es'));
  assert.equal(es.searchParams.get('lang'), 'en');
  assert.equal(es.searchParams.get('lat'), '-37.81');
  assert.equal(es.searchParams.get('lon'), '144.96');
});

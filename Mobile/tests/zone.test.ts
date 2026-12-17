import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ZONE_M, ZONE_KM, zoneMetres } from '../src/create/zone.ts';
import { RANGES } from '../src/events/geo.ts';

// Audit #2, Issue 8: the sharing zone is a slider. The server takes whole metres from 1000 to 10000 for a new event
// (albumController.js readEventFields), and the Social page looks up to 10 km.
test('every place on the slider is a zone the server takes', () => {
  for (let km = ZONE_KM.min; km <= ZONE_KM.max; km += ZONE_KM.step) {
    const m = zoneMetres(km);
    assert.ok(Number.isInteger(m) && m >= 1000 && m <= 10000, `${km} km -> ${m}`);
  }
  assert.ok(Number.isInteger(DEFAULT_ZONE_M) && DEFAULT_ZONE_M >= 1000);
});

test('it reaches as far as the Social page looks', () => {
  assert.equal(zoneMetres(ZONE_KM.max), Math.max(...RANGES));
});

test('in-between and out-of-range values land on a half kilometre within range', () => {
  assert.equal(zoneMetres(2.3), 2500);
  assert.equal(zoneMetres(2.2), 2000);
  assert.equal(zoneMetres(0.2), 1000);
  assert.equal(zoneMetres(42), 10000);
});

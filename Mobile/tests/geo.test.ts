import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boundsAround, crowded, distanceM, extend, fmtRange, metersPerPixel, nightness, pinScale, ring, sunAlt, sunNow } from '../src/events/geo.ts';

test('a scan ring is a true circle of the right size', () => {
  const pts = ring(-37.81, 144.96, 1000);
  assert.equal(pts.length, 129);
  // closed: the last point is back at the first
  assert.ok(Math.abs(pts[0][0] - pts[128][0]) < 1e-9 && Math.abs(pts[0][1] - pts[128][1]) < 1e-9);
  for (const [lng, lat] of pts) assert.ok(Math.abs(distanceM({ lat: -37.81, lng: 144.96 }, { lat, lng }) - 1000) < 1);
});

test('bounds take in the circle and stretch to extra points', () => {
  const [w, s, e, n] = boundsAround(0, 0, 1000);
  assert.ok(Math.abs(n - 1000 / 111320) < 1e-9 && Math.abs(s + 1000 / 111320) < 1e-9);
  assert.ok(w < 0 && e > 0);
  assert.deepEqual(extend([0, 0, 1, 1], [[2, -1]]), [0, -1, 2, 1]);
});

test('range labels match the website', () => {
  assert.equal(fmtRange(500), '500 m');
  assert.equal(fmtRange(2000), '2 km');
});

test('prints grow with the zoom and stack when crowded', () => {
  assert.equal(pinScale(0), 0.42);
  assert.equal(pinScale(20), 1);
  assert.ok(Math.abs(metersPerPixel(0, 0) - 78271.517) < 0.01);
  const near: [number, number][] = [[144.96, -37.81], [144.961, -37.811]];
  assert.equal(crowded(near, 8), true);     // far out: always one stack
  assert.equal(crowded(near, 12), true);    // ~140 m apart at zoom 12 is a few points on screen
  assert.equal(crowded(near, 18), false);   // close in they spread out
  assert.equal(crowded([near[0]], 3), false);
});

test('the sun: overhead near the equator at noon UTC in March, down at midnight', () => {
  const noon = sunNow(Date.UTC(2026, 2, 20, 12));
  assert.ok(Math.abs(noon.lat) < 1.5 && Math.abs(noon.lng) < 5);
  assert.ok(sunAlt(noon, 0, 0) > 85);
  assert.equal(nightness(sunAlt(noon, 0, 180)), 1);
  assert.equal(nightness(sunAlt(noon, 0, 0)), 0);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPreset, leadFor, LEADS, MAX_LEAD, openingRange, opensAt } from '../src/create/lead.ts';

// Audit #2, Issue 7: Upload open time is a list of the presets and a time of your own. The server takes whole minutes
// from 0 to 1440 before the start (albumController.js readEventFields).
const start = new Date('2026-07-04T18:00:00Z');

test('the presets are all ones the server takes', () => {
  for (const l of LEADS) assert.ok(Number.isInteger(l) && l >= 0 && l <= MAX_LEAD);
  assert.ok(isPreset(60));
  assert.ok(!isPreset(45));
});

test('a picked time becomes whole minutes before the start', () => {
  assert.equal(leadFor(start, new Date('2026-07-04T17:15:00Z')), 45);
  assert.equal(leadFor(start, new Date('2026-07-04T16:29:40Z')), 90);
  assert.equal(leadFor(start, opensAt(start, 135)), 135);
});

test('a picked time outside a day before the start is kept within it', () => {
  assert.equal(leadFor(start, new Date('2026-07-04T19:00:00Z')), 0);
  assert.equal(leadFor(start, new Date('2026-07-02T18:00:00Z')), MAX_LEAD);
});

test('the picker offers from a day before the start up to the start', () => {
  const { min, max } = openingRange(start);
  assert.equal(min.toISOString(), '2026-07-03T18:00:00.000Z');
  assert.equal(max.toISOString(), start.toISOString());
});

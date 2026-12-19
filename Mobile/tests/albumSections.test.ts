import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byYear, featured, liveEvent, matches } from '../src/albums/sections.ts';

const now = Date.parse('2026-12-20T12:00:00Z');
const album = (name: string, over: object = {}) => ({ name, date: '2026-06-01', role: 'guest', saved: false, ...over });

test('a plain album is never the live one, though the server calls it live', () => {
  assert.equal(liveEvent(album('Trip', { live: true, anytimeUploads: true })), false);
  assert.equal(liveEvent(album('Party', { live: true })), true);
});

test('the event going on leads the page, else the next one, else the latest album', () => {
  const trip = album('Trip', { date: '2026-11-09', live: true, anytimeUploads: true });
  const party = album('Party', { startsAt: '2026-12-20T10:00:00Z', live: true });
  const soon = album('Soon', { startsAt: '2026-12-24T10:00:00Z' });
  const later = album('Later', { startsAt: '2027-02-01T10:00:00Z' });
  assert.deepEqual(featured([trip, later, party, soon], now), { album: party, why: 'live' });
  assert.deepEqual(featured([trip, later, soon], now), { album: soon, why: 'next' });
  assert.deepEqual(featured([album('Old', { date: '2025-01-01' }), trip], now), { album: trip, why: 'latest' });
  assert.equal(featured([], now), null);
});

test('filters and search keep what they say', () => {
  const host = album('Rooftop Birthday', { role: 'host', venue: { address: '12 Collins Street' } });
  const joined = album('Summer in Lisbon', { place: 'Lisbon, Portugal', saved: true });
  assert.equal(matches(host, 'hosting', ''), true);
  assert.equal(matches(joined, 'hosting', ''), false);
  assert.equal(matches(joined, 'joined', ''), true);
  assert.equal(matches(host, 'joined', ''), false);
  assert.equal(matches(joined, 'saved', ''), true);
  assert.equal(matches(host, 'saved', ''), false);
  assert.equal(matches(host, 'all', '  collins '), true, 'by address');
  assert.equal(matches(joined, 'all', 'LISBON'), true, 'by name or place, any case');
  assert.equal(matches(joined, 'all', 'collins'), false);
  assert.equal(matches(joined, 'hosting', 'lisbon'), false, 'both have to keep it');
});

test('years run newest first, and so do the albums in them', () => {
  const list = [album('a', { date: '2025-03-01' }), album('b', { date: '2026-01-05' }), album('c', { date: '2026-08-05' }), album('d', { date: '' })];
  assert.deepEqual(byYear(list).map(([y, l]) => [y, l.map((a) => a.name)]), [['2026', ['c', 'b']], ['2025', ['a']], ['', ['d']]]);
});

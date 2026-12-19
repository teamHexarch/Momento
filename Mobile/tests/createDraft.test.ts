import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAFT_LIFE, packDraft, readDraft, type Draft } from '../src/create/draft.ts';

const now = Date.parse('2026-12-20T12:20:00Z');
const draft: Draft = {
  kind: 'event', name: 'Rooftop', date: '2026-12-20T12:20:00.000Z', place: '', startsAt: '2026-12-21T18:00:00.000Z', endsAt: '2026-12-21T22:00:00.000Z',
  lead: 60, venue: { name: 'Sky Bar', address: 'Melbourne', lat: -37.8, lng: 144.9, placeId: 'x' }, query: 'Sky Bar', radiusM: 2000,
  checkLocation: true, publicEvent: false, games: true,
};

test('what was filled in comes back as it was', () => {
  assert.deepEqual(readDraft(packDraft(draft, now), now + 60000), draft);
});

test('an event that ended while they signed up moves to the next hour, as long as it was', () => {
  const past = { ...draft, startsAt: '2026-12-20T08:00:00.000Z', endsAt: '2026-12-20T11:00:00.000Z' };
  const back = readDraft(packDraft(past, now), now)!;
  assert.equal(back.startsAt, '2026-12-20T13:00:00.000Z');
  assert.equal(back.endsAt, '2026-12-20T16:00:00.000Z');
});

test('an event still going on keeps its times', () => {
  const going = { ...draft, startsAt: '2026-12-20T12:00:00.000Z', endsAt: '2026-12-20T15:00:00.000Z' };
  assert.equal(readDraft(packDraft(going, now), now)!.startsAt, going.startsAt);
});

test('nothing, rubbish or an old draft is no draft', () => {
  assert.equal(readDraft(null, now), null);
  assert.equal(readDraft('', now), null);
  assert.equal(readDraft('{not json', now), null);
  assert.equal(readDraft('{}', now), null);
  assert.equal(readDraft(packDraft(draft, now), now + DRAFT_LIFE), null);
  assert.equal(readDraft(packDraft({ ...draft, startsAt: 'soon' }, now), now), null);
});

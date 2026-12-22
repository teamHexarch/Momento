import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groups, moves, places, rows } from '../src/albums/arrange.ts';

// local times, so the test holds in any time zone
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).toISOString();
const photo = (id: string, by: string, added: string, taken: string | null = added, mine = false) => ({ id, by, mine, at: added, takenAt: taken });
const ids = (list: { photos: { id: string }[] }[]) => list.map((g) => g.photos.map((p) => p.id).join(''));

const album = [
  photo('a', 'Ben', at(22, 0, 5), at(20, 9)),
  photo('b', 'Demo', at(21, 23, 55), null, true),
  photo('c', 'Aisha', at(21, 10), at(20, 12)),
  photo('d', 'Ben', at(20, 10), at(19, 8)),
];

test('the plain grid is one group, newest first, with no heading', () => {
  const g = groups([album[2], album[0], album[3], album[1]], 'uploaded');
  assert.deepEqual(ids(g), ['abcd']);
  assert.deepEqual(rows(g, 'uploaded', 3).map((r) => r.key), ['p:a', 'p:d']);
  assert.deepEqual(groups([], 'uploaded'), []);
});

test('days are the phone’s own: ten minutes across midnight are two days', () => {
  assert.deepEqual(ids(groups(album, 'added')), ['a', 'bc', 'd']);
});

test('date taken goes by the camera’s date, and photos without one come last under no day', () => {
  const g = groups(album, 'taken');
  assert.deepEqual(ids(g), ['ca', 'd', 'b']);
  assert.equal(g[2].key, 'none');
  assert.equal(g[2].day, undefined);
});

test('people are you first, then by name, each newest first', () => {
  const g = groups(album, 'uploader');
  assert.deepEqual(g.map((x) => x.who?.name), ['Demo', 'Aisha', 'Ben']);
  assert.deepEqual(ids(g), ['b', 'c', 'ad']);
});

test('a photo that arrives while grouped joins its own day, wherever the server put it', () => {
  const late = photo('e', 'Elif', at(21, 12));
  assert.deepEqual(ids(groups([...album, late], 'added')), ['a', 'bec', 'd']);
  assert.deepEqual(ids(groups([late, ...album], 'added')), ['a', 'bec', 'd']);
});

test('a photo with a date that can’t be read is kept, undated', () => {
  assert.deepEqual(ids(groups([photo('x', 'Ben', 'soon'), album[0]], 'added')), ['a', 'x']);
});

const sizes = { tile: 100, gap: 8, pad: 16, heading: 40 };
test('each photo’s place follows from the rows above it', () => {
  const grid = places(rows(groups(album, 'uploaded'), 'uploaded', 3), sizes);
  assert.deepEqual(grid.photos.get('a'), { x: 16, y: 0 });
  assert.deepEqual(grid.photos.get('c'), { x: 232, y: 0 });
  assert.deepEqual(grid.photos.get('d'), { x: 16, y: 108 });
  const days = places(rows(groups(album, 'added'), 'added', 3), sizes);
  assert.deepEqual(days.photos.get('a'), { x: 16, y: 48 });
  assert.deepEqual(days.photos.get('c'), { x: 124, y: 204 }, 'heading, a row, heading');
  assert.equal(days.height, 48 * 3 + 108 * 3);
});

test('photos in view both times glide; the rest fade where they are; out of view both times, nothing', () => {
  const before = new Map([['a', { x: 0, y: 0 }], ['b', { x: 0, y: 900 }], ['c', { x: 0, y: 2000 }], ['gone', { x: 0, y: 10 }]]);
  const after = new Map([['a', { x: 0, y: 500 }], ['b', { x: 0, y: 48 }], ['c', { x: 0, y: 3000 }], ['new', { x: 9, y: 9 }]]);
  const got = Object.fromEntries(moves(before, after, 100, 0, 800).map((m) => [m.id, m]));
  assert.deepEqual(Object.keys(got).sort(), ['a', 'b', 'gone', 'new']);
  assert.deepEqual(got.a, { id: 'a', from: { x: 0, y: 0 }, to: { x: 0, y: 500 } });
  assert.equal(got.b.from, null);
  assert.equal(got.new.from, null);
  assert.equal(got.gone.to, null);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groups, places, rows } from '../src/albums/arrange.ts';
import { photoAt, pull, reached, swept, type Grid } from '../src/albums/sweep.ts';

// 3 columns of 100, 8 apart, 20 from the edges: 356 wide. Two days: 5 photos, then 2, under headings of 34
const at = (day: number, h: number) => new Date(2026, 11, day, h).toISOString();
const photos = [...'abcde'].map((id, i) => ({ id, by: 'Ben', at: at(22, 20 - i) })).concat([...'fg'].map((id, i) => ({ id, by: 'Ben', at: at(21, 20 - i) })));
const laid = places(rows(groups(photos, 'added'), 'added', 3), { tile: 100, gap: 8, pad: 20, heading: 34 });
const grid: Grid = { lines: laid.lines, tile: 100, gap: 8, pad: 20, width: 356, rtl: false };
const ids = photos.map((p) => p.id);
const middle = (id: string) => { const p = laid.photos.get(id)!; return [p.x + 50, p.y + 50] as const; };

test('every photo is found where it is laid out, either way round', () => {
  ids.forEach((id, i) => {
    const [x, y] = middle(id);
    assert.equal(photoAt(grid, x, y), i);
    assert.equal(reached(grid, x, y), i);
    assert.equal(photoAt({ ...grid, rtl: true }, 356 - x, y), i);
  });
});

test('a drag begins only on a photo, not on a heading, a margin or the end of a short row', () => {
  assert.equal(photoAt(grid, 70, 10), -1);
  assert.equal(photoAt(grid, 5, middle('a')[1]), -1);
  assert.equal(photoAt(grid, 290, middle('d')[1]), -1);
  assert.equal(photoAt(grid, 70, laid.height + 50), -1);
  assert.equal(photoAt({ ...grid, lines: [] }, 70, 70), -1);
});

test('dragged past the photos it holds on to the nearest in reading order', () => {
  assert.equal(reached(grid, 70, -300), 0);
  assert.equal(reached(grid, 340, middle('d')[1]), 4, 'the end of a short row');
  assert.equal(reached(grid, 0, middle('d')[1]), 3);
  assert.equal(reached(grid, 70, laid.headings.get([...laid.headings.keys()][1])!.y + 20), 4, 'a heading: the last photo before it');
  assert.equal(reached(grid, 70, laid.height + 500), 6);
  assert.equal(reached({ ...grid, lines: [] }, 70, 70), -1);
});

test('all from the first to the one under the finger, either way, and dragging back lets them go', () => {
  const before = new Set(['g']);
  assert.deepEqual([...swept(before, ids, 1, 3, true)].sort(), ['b', 'c', 'd', 'g']);
  assert.deepEqual([...swept(before, ids, 1, 0, true)].sort(), ['a', 'b', 'g']);
  assert.deepEqual([...swept(before, ids, 1, 1, true)].sort(), ['b', 'g']);
  assert.deepEqual([...before], ['g']);
});

test('begun on a selected photo it takes them away, and coming back selects again only what was', () => {
  const before = new Set(['b', 'c', 'e']);
  assert.deepEqual([...swept(before, ids, 1, 4, false)], []);
  assert.deepEqual([...swept(before, ids, 1, 2, false)], ['e']);
});

test('the list scrolls near its edges, faster the nearer, and only once the finger has gone that way', () => {
  assert.equal(pull(400, 300, 800, 124), 0);
  assert.ok(pull(690, 300, 800, 124) > 0);
  assert.ok(pull(740, 300, 800, 124) > pull(690, 300, 800, 124));
  assert.ok(pull(10, 300, 800, 124) < pull(60, 300, 800, 124));
  assert.ok(pull(60, 300, 800, 124) < 0);
  assert.equal(pull(740, 738, 800, 124), 0);
  assert.equal(pull(30, 32, 800, 124), 0);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bounds, clamp, dragged, MAX_ZOOM, RUBBER, settle, soft, zoomAt } from '../src/photo/zoomMath.ts';

const page = { width: 400, height: 800 };
// a landscape photo shown whole: across the width, 200 tall
const wide = { width: 400, height: 200 };

test('a zoomed photo moves only as far as it has grown past the page, and not at all whole', () => {
  assert.deepEqual(bounds(1, page, wide), { x: 0, y: 0 });
  assert.deepEqual(bounds(2, page, wide), { x: 200, y: 0 }, 'twice as big: 400 points wider, 200 each way; 400 tall still fits');
  assert.deepEqual(bounds(4, page, wide), { x: 600, y: 0 });
  assert.deepEqual(bounds(8, page, wide).y, 400);
});

test('zooming round the fingers keeps the bit of the photo under them under them', () => {
  const z = { s: 1, tx: 0, ty: 0 };
  // in the middle: nothing moves, it only grows
  assert.deepEqual(zoomAt(z, 2, 200, 400, page), { s: 2, tx: 0, ty: 0 });
  // 100 points right of the middle: that point must stay put, so the photo moves left by 100
  const off = zoomAt(z, 2, 300, 400, page);
  assert.deepEqual(off, { s: 2, tx: -100, ty: 0 });
  // the point under the fingers is the same before and after: (p - t) / s
  const under = (at: { s: number; tx: number }) => (100 - at.tx) / at.s;
  assert.equal(under(z), under(off));
  const more = zoomAt(off, 3, 300, 400, page);
  assert.equal(under(more), under(z));
});

test('a pinch gives a little past 4 times and under whole, and none in between', () => {
  assert.equal(soft(2), 2);
  assert.equal(soft(1), 1);
  assert.equal(soft(MAX_ZOOM), MAX_ZOOM);
  assert.ok(soft(6) > MAX_ZOOM && soft(6) < 5, 'resists past 4');
  assert.ok(soft(0.5) < 1 && soft(0.5) > 0.5, 'resists under whole');
  assert.ok(soft(0) > 0, 'never nothing');
});

test('a drag moves the photo in full inside its edges and a third as much past them, outward only', () => {
  assert.equal(dragged(0, 50, 200), 50);
  assert.equal(dragged(200, 30, 200), 200 + 30 * RUBBER, 'past the edge, outward');
  assert.equal(dragged(250, -30, 200), 220, 'past the edge, back inward: in full');
  assert.equal(dragged(-250, -10, 200), -250 - 10 * RUBBER);
  assert.equal(dragged(0, 10, 0), 10 * RUBBER, 'nowhere to go (it fits): only the give');
  assert.equal(dragged(190, 30, 200), 220, 'inside: in full, even if it ends past the edge');
  assert.equal(clamp(250, 200), 200);
  assert.equal(clamp(-250, 200), -200);
  assert.equal(clamp(50, 200), 50);
});

test('let go, it comes back to whole under 1 time, back to 4 times past it, and back inside its edges', () => {
  assert.deepEqual(settle({ s: 0.7, tx: 30, ty: -20 }, 200, 400, page, wide), { s: 1, tx: 0, ty: 0 });
  assert.deepEqual(settle({ s: 1.005, tx: 3, ty: 0 }, 200, 400, page, wide), { s: 1, tx: 0, ty: 0 }, 'a hair over whole is whole');
  // twice as big, dragged 300 left: it can only go 200 each way, and not up or down at all
  assert.deepEqual(settle({ s: 2, tx: -300, ty: 50 }, 200, 400, page, wide), { s: 2, tx: -200, ty: 0 });
  // past 4 in the middle: back to 4, still in the middle
  assert.deepEqual(settle({ s: 5, tx: 0, ty: 0 }, 200, 400, page, wide), { s: 4, tx: 0, ty: 0 });
  // past 4 round a point off the middle: shrinks back round that point, then kept inside
  const back = settle({ s: 5, tx: -500, ty: 0 }, 300, 400, page, wide);
  assert.equal(back.s, 4);
  assert.equal(back.tx, 100 - (100 - -500) * 0.8);
  assert.ok(Math.abs(back.tx) <= bounds(4, page, wide).x);
});

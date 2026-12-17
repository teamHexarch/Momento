import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findTile, fitRect, onScreen, shapeOf, zoomTile, type Rect } from '../src/ui/zoom.ts';

const find = (id: string) => new Promise<Rect | null>((done) => findTile(id, done));

test('a photo shown whole sits in the middle: a wide one across the width, a tall one down the height (Audit #2, Issue 12)', () => {
  assert.deepEqual(fitRect(2, 400, 800), { x: 0, y: 300, width: 400, height: 200 });
  assert.deepEqual(fitRect(0.25, 400, 800), { x: 100, y: 0, width: 200, height: 800 });
  assert.deepEqual(fitRect(0.5, 400, 800), { x: 0, y: 0, width: 400, height: 800 });
});

test('a photo whose shape isn’t known yet opens as a square', () => {
  assert.deepEqual(fitRect(undefined, 400, 800), { x: 0, y: 200, width: 400, height: 400 });
  assert.deepEqual(fitRect(Number.NaN, 400, 800), fitRect(1, 400, 800));
});

test('only a tile that can be seen is flown back into', () => {
  assert.equal(onScreen({ x: 10, y: 100, width: 120, height: 120 }, 400, 800), true);
  assert.equal(onScreen({ x: 10, y: -90, width: 120, height: 120 }, 400, 800), true, 'partly under the top');
  assert.equal(onScreen({ x: 10, y: -200, width: 120, height: 120 }, 400, 800), false, 'scrolled away');
  assert.equal(onScreen({ x: 10, y: 900, width: 120, height: 120 }, 400, 800), false);
  assert.equal(onScreen({ x: 10, y: 100, width: 0, height: 0 }, 400, 800), false);
});

test('a grid tile says where it is and its photo’s shape, and stops once it has gone', async () => {
  const tile = zoomTile('p1');
  const view = { measureInWindow: (done: (x: number, y: number, w: number, h: number) => void) => done(4, 160, 120, 120) };
  const detach = tile.ref(view);
  tile.onLoad({ nativeEvent: { source: { width: 320, height: 240 } } });
  assert.deepEqual(await find('p1'), { x: 4, y: 160, width: 120, height: 120 });
  assert.equal(shapeOf('p1'), 320 / 240);
  detach?.();
  assert.equal(await find('p1'), null);
  assert.equal(await find('never-shown'), null);
});

test('a tile that never answers doesn’t hold the photo up', async () => {
  const detach = zoomTile('p2').ref({ measureInWindow: () => {} });
  assert.equal(await find('p2'), null);
  detach?.();
});

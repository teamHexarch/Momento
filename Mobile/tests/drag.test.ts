import assert from 'node:assert/strict';
import { test } from 'node:test';
import { motion } from '../src/theme/tokens.ts';
import { dragIntent, LAND, widthAt } from '../src/ui/glass/drag.ts';

test('the glass is picked up by the first step sideways, before the page would scroll (8)', () => {
  assert.equal(dragIntent(2, 1, 20), 'wait');
  assert.equal(dragIntent(5, 0, 20), 'slide');
  assert.equal(dragIntent(-5, 4, 20), 'slide');
  assert.equal(dragIntent(6, -7, 30), 'slide');
});

test('a finger that rests a moment picks it up too', () => {
  assert.equal(dragIntent(0, 1, 60), 'wait');
  assert.equal(dragIntent(1, 2, 130), 'slide');
});

test('a swipe up or down leaves the page to scroll', () => {
  assert.equal(dragIntent(2, 7, 40), 'wait');
  assert.equal(dragIntent(2, 14, 40), 'scroll');
  assert.equal(dragIntent(5, -30, 60), 'scroll');
  assert.equal(dragIntent(1, 20, 400), 'scroll');
});

test('the glass changes width gradually between options, never in a jump', () => {
  const options = [{ x: 4, width: 50 }, { x: 58, width: 80 }, { x: 142, width: 120 }];
  for (const o of options) assert.equal(widthAt(o.x + o.width / 2, options), o.width);
  assert.equal(widthAt(0, options), 50);
  assert.equal(widthAt(999, options), 120);
  let last = widthAt(0, options);
  for (let at = 0; at < 270; at += 1) { const w = widthAt(at, options); assert.ok(Math.abs(w - last) < 1, `${at}`); last = w; }
  assert.equal(widthAt(98, [...options].reverse()), 80);
});

test('the glass never overshoots, and has all but landed when the work it waits for starts', () => {
  for (const s of [motion.spring.lensSlide, motion.spring.lensOpen, motion.spring.lensFollow]) {
    assert.ok(s.damping / (2 * Math.sqrt(s.stiffness * s.mass)) >= 0.999);
  }
  // a critically damped spring's way still to go
  const w = Math.sqrt(motion.spring.lensSlide.stiffness), t = LAND / 1000;
  assert.ok((1 + w * t) * Math.exp(-w * t) < 0.1);
  assert.ok(LAND <= 200);
});

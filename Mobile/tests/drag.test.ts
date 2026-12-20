import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dragIntent } from '../src/ui/glass/drag.ts';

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

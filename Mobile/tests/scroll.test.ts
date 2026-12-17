import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsScroll } from '../src/ui/scroll.ts';

test('a page that fits stays still; one taller than the screen scrolls (Audit #2, Issue 15)', () => {
  assert.equal(needsScroll(700, 800), false);
  assert.equal(needsScroll(800, 800), false);
  assert.equal(needsScroll(800.4, 800), false, 'a fraction of a point is rounding');
  assert.equal(needsScroll(900, 800), true);
});

test('overflowing only by the room under the last button does not scroll; more than that does', () => {
  assert.equal(needsScroll(830, 800, 32), false);
  assert.equal(needsScroll(832, 800, 32), false);
  assert.equal(needsScroll(840, 800, 32), true, 'a small phone, or the keyboard up, can still reach everything');
});

test('nothing measured yet: still, until it is', () => {
  assert.equal(needsScroll(900, 0), false);
  assert.equal(needsScroll(0, 800), false);
});

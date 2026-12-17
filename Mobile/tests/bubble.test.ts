import { test } from 'node:test';
import assert from 'node:assert/strict';
import { free, growth, grownAt, HOLD, isBubbleHref, isBubbleRoute, MOST, pointRect, pop, seen, shownAt } from '../src/ui/bubble/rules.ts';

test('a second tap opens nothing until the first page is open', () => {
  assert.equal(free(null, 1000), true, 'nothing opening');
  // a page that isn't a bubble (a photo): HOLD after the tap
  assert.equal(free({ at: 1000, waiting: false }, 1000 + 120), false, 'a double tap');
  assert.equal(free({ at: 1000, waiting: false }, 1000 + 300), false, 'a triple tap');
  assert.equal(free({ at: 1000, waiting: false }, 1000 + HOLD), true);
  // a bubble: also until it has grown
  assert.equal(free({ at: 1000, waiting: true }, 1000 + HOLD + 200), false, 'still growing');
  assert.equal(free({ at: 1000, waiting: false }, 1000 + HOLD + 200), true, 'grown');
  // a bubble grown quickly still holds for HOLD
  assert.equal(free({ at: 1000, waiting: false }, 1000 + HOLD - 1), false);
});

test('a page that never says it has opened doesn’t lock the app for good', () => {
  assert.equal(free({ at: 1000, waiting: true }, 1000 + MOST - 1), false);
  assert.equal(free({ at: 1000, waiting: true }, 1000 + MOST), true);
  assert.equal(free({ at: 5000, waiting: true }, 1000), true, 'the clock went back');
});

test('every page but the tabs, the photo, the island and signing in is a bubble', () => {
  for (const name of ['notifications', 'album/[id]', 'album-settings/[id]', 'bin', 'bookmarks', 'create', 'games/[albumId]', 'join/[code]', 'settings/[section]', 'support', 'about', 'terms', 'privacy', 'reviews']) {
    assert.equal(isBubbleRoute(name), true, name);
  }
  for (const name of ['(tabs)', 'photo/[id]', 'how-it-works', 'login', 'signup', 'google']) assert.equal(isBubbleRoute(name), false, name);
});

test('a link says whether it opens a bubble', () => {
  assert.equal(isBubbleHref('/notifications'), true);
  assert.equal(isBubbleHref({ pathname: '/album/[id]' }), true);
  assert.equal(isBubbleHref('/album/abc?invite=1'), true);
  assert.equal(isBubbleHref({ pathname: '/settings/[section]' }), true, 'a settings page');
  assert.equal(isBubbleHref('/settings'), false, 'the Settings tab');
  assert.equal(isBubbleHref('/'), false);
  assert.equal(isBubbleHref('/(tabs)/albums'), false);
  assert.equal(isBubbleHref('/events'), false);
  assert.equal(isBubbleHref({ pathname: '/photo/[id]' }), false, 'the photo zooms out of its tile');
  assert.equal(isBubbleHref('/login'), false);
  assert.equal(isBubbleHref('/how-it-works'), false);
});

const card = { x: 10, y: 60, w: 380, h: 700 };

test('the card starts over what was tapped, and ends as itself', () => {
  const bell = { x: 330, y: 40, w: 48, h: 48 };
  const g = growth(bell, card);
  const start = grownAt(g, 0);
  // the card's centre, moved, is the bell's centre; scaled, it is the bell's size
  assert.equal(card.x + card.w / 2 + start.translateX, bell.x + bell.w / 2);
  assert.equal(card.y + card.h / 2 + start.translateY, bell.y + bell.h / 2);
  assert.ok(Math.abs(card.w * start.scaleX - bell.w) < 1e-9);
  assert.ok(Math.abs(card.h * start.scaleY - bell.h) < 1e-9);
  // open, nothing is left over (a photo's tile is measured where it is)
  const open = grownAt(g, 1);
  for (const v of [open.translateX, open.translateY]) assert.ok(v === 0);
  assert.deepEqual([open.scaleX, open.scaleY], [1, 1]);
  // half way, half way
  const half = grownAt(g, 0.5);
  assert.equal(half.translateX, start.translateX / 2);
  assert.ok(Math.abs(half.scaleX - (1 + start.scaleX) / 2) < 1e-9);
});

test('the card grows out of the right place in Arabic and Urdu too: places are on the screen, not the page', () => {
  // the same row, laid out right to left, sits on the other side: the card comes from there
  const left = growth({ x: 16, y: 300, w: 120, h: 60 }, card);
  const right = growth({ x: 400 - 16 - 120, y: 300, w: 120, h: 60 }, card);
  assert.ok(left.dx < 0 && right.dx > 0);
});

test('with nothing to grow from it pops from the middle; a spring past 1 swells a little', () => {
  const start = grownAt(pop(), 0);
  assert.ok(start.translateX === 0 && start.translateY === 0);
  assert.deepEqual([start.scaleX, start.scaleY], [0.9, 0.9]);
  assert.ok(grownAt(pop(), 1.05).scaleX > 1);
});

test('the glass comes first, then the page on it; fading (less motion, no origin) everything together', () => {
  assert.deepEqual(shownAt(0, false), { dim: 0, panel: 0, content: 0 });
  const early = shownAt(0.3, false);
  assert.ok(early.panel > 0.8 && early.content === 0);
  assert.deepEqual(shownAt(1.1, false), { dim: 1, panel: 1, content: 1 }, 'never past 1');
  assert.deepEqual(shownAt(0.5, true), { dim: 0.5, panel: 0.5, content: 0.5 });
});

test('a touch without a view is a small square round the finger; only what can be seen is grown from', () => {
  assert.deepEqual(pointRect(100, 200), { x: 80, y: 180, w: 40, h: 40 });
  assert.equal(seen({ x: 10, y: 10, w: 40, h: 40 }, 400, 800), true);
  assert.equal(seen({ x: 10, y: -100, w: 40, h: 40 }, 400, 800), false);
  assert.equal(seen({ x: 10, y: 10, w: 0, h: 0 }, 400, 800), false);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { free, HOLD, isBubbleHref, isBubbleRoute, MOST, pointRect } from '../src/ui/bubble/rules.ts';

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
  for (const name of ['notifications', 'album/[id]', 'album-settings/[id]', 'bin', 'bookmarks', 'create', 'games/[albumId]', 'join/[code]', 'settings/[section]', 'support', 'about', 'terms', 'privacy', 'reviews', 'sample']) {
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

test('a touch without a view is a small square round the finger', () => {
  assert.deepEqual(pointRect(100, 200), { x: 80, y: 180, w: 40, h: 40 });
});

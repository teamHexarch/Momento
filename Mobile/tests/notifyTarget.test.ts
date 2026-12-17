import { test } from 'node:test';
import assert from 'node:assert/strict';
import { targetOf } from '../src/notify/target.ts';

// Audit #2, Issue 13: a reaction to your photo opens that photo, inside its album
test('a reaction opens the photo, with its album for swiping', () => {
  assert.deepEqual(targetOf({ type: 'reaction', albumId: 'a1', photoId: 'p1' }),
    { pathname: '/photo/[id]', params: { id: 'p1', album: 'a1' } });
});

test('new photos, requests and the rest open their album', () => {
  assert.deepEqual(targetOf({ type: 'photos', albumId: 'a1', photoId: 'p1' }), { pathname: '/album/[id]', params: { id: 'a1' } });
  assert.deepEqual(targetOf({ type: 'request', albumId: 'a1' }), { pathname: '/album/[id]', params: { id: 'a1' } });
});

test('a group invite opens Social; with nothing to open, nothing', () => {
  assert.deepEqual(targetOf({ type: 'invite' }), { pathname: '/events' });
  assert.equal(targetOf({ type: 'review-approved' }), null);
  assert.equal(targetOf({}), null);
});

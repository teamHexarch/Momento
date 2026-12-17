import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmed, dropped, liked, LIKE, pending, picked, restored, withReaction, type Row } from '../src/photo/optimistic.ts';
import { enterViewer } from '../src/photo/guard.ts';

test('a reaction counts at once: the new one up, your old one down, gone at none', () => {
  assert.deepEqual(withReaction({}, '🔥'), { reactions: { '🔥': 1 }, reaction: '🔥' });
  assert.deepEqual(withReaction({ reactions: { '🔥': 1, '❤️': 3 }, reaction: '🔥' }, '❤️'), { reactions: { '❤️': 4 }, reaction: '❤️' });
  assert.deepEqual(withReaction({ reactions: { '🔥': 2 }, reaction: '🔥' }, null), { reactions: { '🔥': 1 }, reaction: null });
  assert.deepEqual(withReaction({ reactions: { '🔥': 2 }, reaction: '🔥' }, '🔥'), { reactions: { '🔥': 2 }, reaction: '🔥' }, 'the same again changes nothing');
  const before = { reactions: { '😂': 1 }, reaction: '😂' };
  withReaction(before, '🎉');
  assert.deepEqual(before, { reactions: { '😂': 1 }, reaction: '😂' }, 'the old counts are kept as they were, to go back to');
});

test('choosing your own emoji again takes it back; a double tap only ever likes', () => {
  assert.equal(picked('🔥', '🔥'), null);
  assert.equal(picked('🔥', '😂'), '😂');
  assert.equal(picked(null, '😂'), '😂');
  assert.equal(liked(null), LIKE);
  assert.equal(liked('🔥'), LIKE, 'another reaction becomes a like');
  assert.equal(liked(LIKE), null, 'liked already: nothing to send, never un-liked');
});

const mk = (id: string, text = id): Row => ({ id, text, by: 'Chloe', at: '2026-12-18T10:00:00Z' });

test('your comment shows at once, sending, then becomes the server’s copy', () => {
  const list = [mk('a')];
  const sent = pending(list, mk('tmp', 'Such a good shot!'));
  assert.deepEqual(sent.map((x) => [x.id, !!x.sending]), [['a', false], ['tmp', true]]);
  assert.equal(list.length, 1, 'the old list is untouched');
  const real = { ...mk('c9', 'Such a good shot!'), canDelete: true };
  assert.deepEqual(confirmed(sent, 'tmp', real), [mk('a'), { ...real, key: 'tmp' }], 'in the same place in the list, as the same row');
  assert.deepEqual(pending(null, mk('tmp')).length, 1, 'before the list has loaded');
});

test('a comment that came in with a reload as well is listed once', () => {
  const real = mk('c9');
  assert.deepEqual(confirmed([mk('a'), real, { ...mk('tmp'), sending: true }], 'tmp', real), [mk('a'), real]);
});

test('a comment refused or deleted goes, and a delete that fails puts it back where it was', () => {
  const list = [mk('a'), mk('b'), mk('c')];
  const less = dropped(list, 'b');
  assert.deepEqual(less.map((x) => x.id), ['a', 'c']);
  assert.deepEqual(restored(less, mk('b'), 1).map((x) => x.id), ['a', 'b', 'c']);
  assert.deepEqual(restored(less, mk('b'), 9).map((x) => x.id), ['a', 'c', 'b'], 'past the end: on the end');
  assert.deepEqual(restored(less, mk('b'), -1).map((x) => x.id), ['b', 'a', 'c']);
  assert.deepEqual(restored(list, mk('b'), 1).map((x) => x.id), ['a', 'b', 'c'], 'never twice');
});

test('a viewer pushed again straight after another closes itself; one later, or after the first closed, opens', () => {
  const first = enterViewer(1000);
  assert.equal(first.dupe, false);
  assert.equal(enterViewer(1300).dupe, true, 'the second of a double tap');
  assert.equal(enterViewer(2500).dupe, false, 'a notification tapped a while later');
  first.leave();
  const again = enterViewer(2600);
  assert.equal(again.dupe, true, 'the one from 2500 is still open');
});

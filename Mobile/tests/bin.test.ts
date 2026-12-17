import { test } from 'node:test';
import assert from 'node:assert/strict';
import { binActions, binKind, binList, stillThere, toggled } from '../src/files/bin.ts';

test('a hidden photo full size can be shown again, bookmarked, saved, and deleted when it’s yours to delete (Audit #2 Issue 10)', () => {
  assert.deepEqual(binActions('hidden', true), ['unhide', 'bookmark', 'save', 'delete']);
  assert.deepEqual(binActions('hidden', false), ['unhide', 'bookmark', 'save']);
  assert.deepEqual(binActions('hidden'), ['unhide', 'bookmark', 'save']);
});

test('a deleted photo full size can be restored or deleted for good, whoever added it', () => {
  assert.deepEqual(binActions('deleted', false), ['restore', 'purge']);
  assert.deepEqual(binActions('deleted', true), ['restore', 'purge']);
});

test('only Deleted and Hidden open the viewer on their own lists', () => {
  assert.equal(binKind('hidden'), 'hidden');
  assert.equal(binKind('deleted'), 'deleted');
  assert.equal(binKind(undefined), null);
  assert.equal(binKind('bookmarks'), null);
  assert.notEqual(binList('hidden'), binList('deleted'));
});

test('choosing a photo twice lets it go, and leaves the old choice as it was', () => {
  const none = new Set<string>();
  const one = toggled(none, 'a');
  assert.deepEqual([...one], ['a']);
  assert.deepEqual([...toggled(one, 'b')].sort(), ['a', 'b']);
  assert.deepEqual([...toggled(one, 'a')], []);
  assert.equal(none.size, 0);
});

test('photos shown again, restored or deleted are no longer chosen', () => {
  assert.deepEqual([...stillThere(new Set(['a', 'b', 'c']), ['b', 'c', 'd'])].sort(), ['b', 'c']);
  assert.deepEqual([...stillThere(new Set(['a']), [])], []);
});

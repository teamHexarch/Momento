import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookmarkTarget, setBookmarks } from '../src/files/bookmarks.ts';

// Audit #2, Issue 11: an album's Select can bookmark many photos at once, one request a photo (the server's only way)

test('Bookmark adds the photos to Saved, unless every one is there already (then it takes them out)', () => {
  assert.equal(bookmarkTarget([{ bookmarked: false }, { bookmarked: true }]), true);
  assert.equal(bookmarkTarget([{}, {}]), true);
  assert.equal(bookmarkTarget([{ bookmarked: true }, { bookmarked: true }]), false);
  assert.equal(bookmarkTarget([]), true);
});

test('only photos that change are sent, a few at a time', async () => {
  const photos = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, bookmarked: i < 3 }));
  const sent: string[] = [];
  let now = 0;
  let most = 0;
  const r = await setBookmarks(photos, true, async (id, on) => {
    now++; most = Math.max(most, now);
    await new Promise((done) => setTimeout(done, 2));
    sent.push(id); now--;
    return on;
  }, 3);
  assert.deepEqual([...sent].sort(), ['p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9']);
  assert.equal(r.changed.length, 7);
  assert.equal(r.already, 3);
  assert.equal(r.error, null);
  assert.ok(most <= 3, `no more than 3 at once, saw ${most}`);
});

test('the first refusal (the server’s cap) stops the rest, and what was done is kept', async () => {
  const photos = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}` }));
  let calls = 0;
  const refused = new Error('That’s a lot at once');
  const r = await setBookmarks(photos, true, async () => {
    calls++;
    if (calls === 3) throw refused;
    return true;
  }, 1);
  assert.equal(r.error, refused);
  assert.deepEqual(r.changed, ['p0', 'p1']);
  assert.equal(calls, 3, 'nothing is sent after the refusal');
});

test('a photo the server wouldn’t change doesn’t count as changed', async () => {
  const r = await setBookmarks([{ id: 'a' }, { id: 'b' }], true, async (id) => id === 'a');
  assert.deepEqual(r.changed, ['a']);
});

test('taking photos out of Saved sends only the bookmarked ones', async () => {
  const sent: [string, boolean][] = [];
  await setBookmarks([{ id: 'a', bookmarked: true }, { id: 'b' }], false, async (id, on) => { sent.push([id, on]); return on; });
  assert.deepEqual(sent, [['a', false]]);
});

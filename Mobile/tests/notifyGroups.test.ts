import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asking } from '../src/albums/waiting.ts';
import { afterClear, groupNotifications, iconOf, levelOf, levelOfItem, stillWaiting, wordsOf } from '../src/notify/groups.ts';

const n = (id: string, type: string, read = false, extra: object = {}) => ({ id, type, read, at: `2026-12-1${id}T10:00:00Z`, text: `server words ${id}`, by: 'Sam', albumName: 'Beach day', ...extra });
// the app's t(): English with $1/%1 filled in, as in src/i18n
const t = (en: string, ...v: (string | number)[]) => en.replace(/[%$](\d)/g, (m, i) => String(v[Number(i) - 1] ?? m));

test('join requests, invites and closing albums need you; wins and approvals are for you; the rest is activity', () => {
  assert.equal(levelOf('request'), 'needs');
  assert.equal(levelOf('invite'), 'needs');
  assert.equal(levelOf('closing'), 'needs');
  assert.equal(levelOf('game-won'), 'you');
  assert.equal(levelOf('review-declined'), 'you');
  assert.equal(levelOf('photos'), 'activity');
  assert.equal(levelOf('something-new-from-the-server'), 'activity');
});

test('an album that is still open needs you; one that has already closed is only news', () => {
  assert.equal(levelOfItem({ type: 'closing', body: 'Add any last photos before it’s kept for good.' }), 'needs');
  assert.equal(levelOfItem({ type: 'closing' }), 'you');
  assert.equal(levelOfItem({ type: 'request' }), 'needs');
});

test('the parts come most important first, keep the server’s order, count what’s new and leave out empty ones', () => {
  const list = [n('1', 'photos'), n('2', 'request'), n('3', 'like', true), n('4', 'request', true), n('5', 'joined')];
  const groups = groupNotifications(list);
  assert.deepEqual(groups.map((g) => g.level), ['needs', 'activity']);
  assert.deepEqual(groups[0].items.map((i) => i.id), ['2', '4']);
  assert.equal(groups[0].unread, 1);
  assert.deepEqual(groups[1].items.map((i) => i.id), ['1', '3', '5']);
  assert.equal(groups[1].unread, 2);
  assert.deepEqual(groupNotifications([]), []);
});

test('the words come from the app (so they are translated), with the server’s own words when it leaves details out', () => {
  assert.equal(wordsOf(n('1', 'photos', false, { count: 3 }), t).text, 'Sam added 3 photos to Beach day');
  assert.equal(wordsOf(n('1', 'photos', false, { count: 1 }), t).text, 'Sam added a photo to Beach day');
  assert.equal(wordsOf(n('1', 'request'), t).text, 'Sam asked to join Beach day');
  assert.ok(wordsOf(n('1', 'request'), t).body);
  // a group invite: the server doesn't send the group's name, so its own sentence stays
  assert.equal(wordsOf(n('7', 'invite'), t).text, 'server words 7');
  assert.equal(wordsOf(n('1', 'joined', false, { by: undefined }), t).text, 'Someone joined Beach day');
});

test('every kind has a badge icon', () => {
  for (const type of ['request', 'invite', 'closing', 'game-won', 'approved', 'review-approved', 'review-declined', 'photos', 'joined', 'like', 'reaction', 'new-kind']) {
    assert.ok(iconOf(type));
  }
});

test('while "Clear all" waits for its Undo, the inbox shows only what came after it, as the server will keep it', () => {
  const list = [n('3', 'photos'), n('2', 'like'), n('1', 'joined')];
  assert.deepEqual(afterClear(list, list[0]?.at).map((x) => x.id), []);
  assert.deepEqual(afterClear(list, list[1]?.at).map((x) => x.id), ['3']);
  assert.deepEqual(afterClear(list).map((x) => x.id), [], 'no time: the server clears them all');
  assert.deepEqual(afterClear(list, 'not a time').map((x) => x.id), ['3', '2', '1']);
});

test('a join request leaves the inbox once nobody is waiting on it any more', () => {
  const ask = (id: string, albumId: string, who?: string) => ({ ...n(id, 'request'), albumId, actor: who ? { id: who } : undefined });
  const list = [ask('1', 'party', 'sam'), ask('2', 'party', 'kim'), ask('3', 'party', 'lee'), ask('4', 'gone', 'sam'), ask('5', 'party'), n('6', 'photos')];
  const albums = [{ id: 'party', requests: [{ user: 'sam', status: 'pending' }, { user: 'lee', status: 'declined' }] }];
  assert.deepEqual(stillWaiting(list, albums).map((x) => x.id), ['1', '5', '6'], 'only Sam still waits; one without a person, and other news, stay');
  assert.equal(stillWaiting(list, null).length, 6, 'the albums couldn’t be fetched: nothing is hidden by mistake');
  assert.equal(stillWaiting(list.slice(0, 1), [{ id: 'party' }]).length, 1, 'an album that doesn’t say who waits hides nothing');
});

test('“waiting” counts people asking to join, not guests without photos', () => {
  assert.equal(asking({ requests: [{ status: 'pending' }, { status: 'declined' }, { status: 'pending' }] }), 2);
  assert.equal(asking({ requests: [], waiting: 3 } as never), 0);
  assert.equal(asking({}), 0);
});

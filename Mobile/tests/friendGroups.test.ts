import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findGroups } from '../src/events/friendGroups.ts';

// Audit #2, Issue 18: Friend Groups has its own view on the Social page, with a search at the top of the list
const group = (name: string, ...members: string[]) => ({ name, members: members.map((m) => ({ name: m })) });
const groups = [group('Beach crew', 'Priya Shah', 'Zoë Martin'), group('Book club', 'Sam Lee'), group('Family', 'Priya Shah', 'Sam Lee')];
const names = (q: string) => findGroups(groups, q).map((g) => g.name);

test('nothing typed shows every group, in its own order', () => {
  assert.deepEqual(names(''), ['Beach crew', 'Book club', 'Family']);
  assert.deepEqual(names('   '), ['Beach crew', 'Book club', 'Family']);
});

test('a group is found by its name or a member’s, whatever the case or accents', () => {
  assert.deepEqual(names('BOOK'), ['Book club']);
  assert.deepEqual(names('sam'), ['Book club', 'Family']);
  assert.deepEqual(names('zoe'), ['Beach crew']);
  assert.deepEqual(names('Zoë'), ['Beach crew']);
});

test('every word typed has to be found', () => {
  assert.deepEqual(names('priya sam'), ['Family']);
  assert.deepEqual(names('family zoe'), []);
  assert.deepEqual(names('nobody'), []);
});

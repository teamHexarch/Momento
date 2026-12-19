import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keeps, people } from '../src/albums/filters.ts';

const you = { by: 'Priya', mine: true, bookmarked: true };
const ben = { by: 'Ben', reactions: { '❤️': 2 } };
const aisha = { by: 'Aisha', reactions: { '❤️': 0 } };

test('each filter keeps what it says', () => {
  assert.deepEqual([you, ben, aisha].map((p) => keeps(p, 'all', null)), [true, true, true]);
  assert.deepEqual([you, ben, aisha].map((p) => keeps(p, 'mine', null)), [true, false, false]);
  assert.deepEqual([you, ben, aisha].map((p) => keeps(p, 'saved', null)), [true, false, false]);
  assert.deepEqual([you, ben, aisha].map((p) => keeps(p, 'reacted', null)), [false, true, false], 'a reaction taken back is none');
  assert.equal(keeps(ben, 'all', 'Ben'), true);
  assert.equal(keeps(ben, 'mine', 'Ben'), false, 'both have to keep it');
});

test('people come once each, you first', () => {
  assert.deepEqual(people([ben, aisha, you, ben]).map((p) => [p.name, p.count]), [['Priya', 1], ['Aisha', 1], ['Ben', 2]]);
});

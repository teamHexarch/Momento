import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayCode, normaliseCode, parseScan } from '../src/join/code.ts';

test('codes are normalised like the server does', () => {
  assert.equal(normaliseCode(' k7q-48dm '), 'K7Q48DM');
  assert.equal(displayCode('k7q48dm'), 'K7Q-48DM');
});

test('a typed or pasted code', () => {
  assert.deepEqual(parseScan('K7Q-48DM'), { kind: 'album', code: 'K7Q48DM' });
  assert.equal(parseScan('K7Q-48'), null);
});

test('share links from the album QR', () => {
  assert.deepEqual(parseScan('https://api.hexarch.org/s/K7Q48DM'), { kind: 'album', code: 'K7Q48DM' });
  assert.deepEqual(parseScan('https://api.hexarch.org/s/GR0UPC0DE'), { kind: 'group', code: 'GR0UPC0DE' });
  assert.deepEqual(parseScan('https://momento.hexarch.org/events?join=K7Q-48DM'), { kind: 'album', code: 'K7Q48DM' });
  assert.deepEqual(parseScan('https://momento.hexarch.org/events?group=AB12CD3'), { kind: 'group', code: 'AB12CD3' });
  assert.deepEqual(parseScan('momento://join/K7Q48DM'), { kind: 'album', code: 'K7Q48DM' });
});

test('other sites are ignored', () => {
  assert.equal(parseScan('https://example.com/s/K7Q48DM'), null);
  assert.equal(parseScan('hello'), null);
});

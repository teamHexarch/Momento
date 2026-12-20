import assert from 'node:assert/strict';
import { test } from 'node:test';
import { typedCode } from '../src/join/code.ts';
import { keepFound, lookupProblem, takeFound } from '../src/join/lookup.ts';

test('a code that finds nothing says why', () => {
  assert.equal(lookupProblem({ status: 404 }), 'unknown');
  assert.equal(lookupProblem({ status: 400 }), 'unknown');
  assert.equal(lookupProblem({ status: 0 }), 'offline');
  for (const e of [{ status: 500 }, { status: 429 }, new Error('x'), null]) assert.equal(lookupProblem(e), 'other');
});

test('an album found on Home goes to its own page, once', () => {
  keepFound('K7Q48DM', { name: 'A' });
  assert.deepEqual(takeFound('K7Q48DM'), { name: 'A' });
  assert.equal(takeFound('K7Q48DM'), null);
  keepFound('K7Q48DM', { name: 'A' });
  assert.equal(takeFound('BEA3301'), null);
  assert.equal(takeFound('K7Q48DM'), null);
});

test('a code can be typed, or pasted bare, with its dash or as a link, also over letters already there', () => {
  assert.equal(typedCode('k7q'), 'K7Q');
  assert.equal(typedCode('K7Q-48DM'), 'K7Q48DM');
  assert.equal(typedCode('https://api.hexarch.org/s/K7Q48DM'), 'K7Q48DM');
  assert.equal(typedCode('ABhttps://momento.hexarch.org/events?join=K7Q48DM', 'AB'), 'K7Q48DM');
  assert.equal(typedCode('ABK7Q48DM', 'AB'), 'K7Q48DM');
  assert.equal(typedCode('K7Q48DMX', 'K7Q48DM'), 'K7Q48DM');
});

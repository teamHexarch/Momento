import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ownsSession, forget, loggedOut, MAX_ACCOUNTS, noSessionCookie, others, remember, sessionCookie, tokenExpiry, tokenFromCookies,
} from '../src/auth/accountList.ts';

// Audit #2, Issue 6: several accounts on one phone
const amy = { id: 'a', name: 'Amy', email: 'amy@example.com' };
const ben = { id: 'b', name: 'Ben', email: 'ben@example.com' };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (exp: number) => `${b64({ alg: 'HS256' })}.${b64({ sub: 'a', jti: 'x', exp })}.c2ln`;

test('the account in use goes first, keeps its login until a new one is given, and appears once', () => {
  let list = remember([], amy, 'tokA', 1);
  list = remember(list, ben, undefined, 2);
  assert.deepEqual(list.map((a) => a.id), ['b', 'a']);
  list = remember(list, { ...amy, name: 'Amy L' }, undefined, 3);
  assert.deepEqual(list.map((a) => a.id), ['a', 'b']);
  assert.equal(list[0].token, 'tokA');
  assert.equal(list[0].name, 'Amy L');
  assert.equal(remember(list, amy, 'tokA2', 4)[0].token, 'tokA2');
});

test('at most five accounts are kept', () => {
  let list: ReturnType<typeof remember> = [];
  for (let i = 0; i < 8; i++) list = remember(list, { id: String(i), name: 'n', email: 'e' }, 't', i);
  assert.equal(list.length, MAX_ACCOUNTS);
  assert.equal(list[0].id, '7');
});

test('logging out takes the account off; a login that ended keeps the account without its token', () => {
  const list = remember(remember([], amy, 'tokA', 1), ben, 'tokB', 2);
  assert.deepEqual(forget(list, 'a').map((a) => a.id), ['b']);
  const ended = loggedOut(list, 'a');
  assert.equal(ended.find((a) => a.id === 'a')?.token, undefined);
  assert.equal(ended.find((a) => a.id === 'b')?.token, 'tokB');
});

test('the others are listed with the ones still logged in first', () => {
  const list = loggedOut(remember(remember(remember([], amy, 't', 1), ben, 't', 2), { id: 'c', name: 'C', email: 'c' }, 't', 3), 'c');
  assert.deepEqual(others(list, 'a').map((a) => a.id), ['b', 'c']);
});

test('the login is read from the Cookie header', () => {
  assert.equal(tokenFromCookies('x=1; momento_session=aa.bb.cc=; y=2'), 'aa.bb.cc=');
  assert.equal(tokenFromCookies('x=1'), '');
});

test('a waiting login is put back only while it still has time left', () => {
  const now = 1_800_000_000_000;
  const token = jwt(now / 1000 + 3600);
  assert.equal(tokenExpiry(token), now / 1000 + 3600);
  assert.equal(sessionCookie(token, now, true), `momento_session=${token}; Max-Age=3600; Path=/; HttpOnly; SameSite=Lax; Secure`);
  assert.equal(sessionCookie(jwt(now / 1000 + 30), now, true), null);
  assert.equal(sessionCookie('not a token', now, true), null);
  assert.match(noSessionCookie(false), /^momento_session=; Max-Age=0;/);
});

test('queued photos require both the selected account and its live session', () => {
  const cookies = 'other=1; momento_session=' + jwt(2000000000);
  assert.equal(ownsSession('a', 'a', cookies), true);
  assert.equal(ownsSession('a', undefined, cookies), false);
  assert.equal(ownsSession('a', 'b', cookies), false);
  assert.equal(ownsSession('b', 'b', cookies), false);
});

test('missing, malformed or ambiguous session cookies stop uploads', () => {
  const session = 'momento_session=' + jwt(2000000000);
  for (const cookie of ['', 'momento_session=invalid', session + '; ' + session]) {
    assert.equal(ownsSession('a', 'a', cookie), false);
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageOf, checkSignup, needsGuardian } from '../src/auth/signupRules.ts';
import { captchaPage, readCaptchaMessage, staysInCaptcha } from '../src/auth/captchaPage.ts';

const now = new Date(2026, 11, 9);
const ok = { name: 'Sam', email: 'sam@example.com', password: 'longenough', birthDate: '2000-05-01', guardianOk: false };

test('age counts whole years, to the day', () => {
  assert.equal(ageOf('2010-12-09', now), 16);
  assert.equal(ageOf('2010-12-10', now), 15);
  assert.equal(ageOf('', now), null);
});

test('sign-up asks for each thing in turn', () => {
  assert.equal(checkSignup(ok, now), null);
  assert.equal(checkSignup({ ...ok, name: '  ' }, now), 'name');
  assert.equal(checkSignup({ ...ok, email: 'sam@' }, now), 'email');
  assert.equal(checkSignup({ ...ok, password: 'short' }, now), 'password');
  assert.equal(checkSignup({ ...ok, birthDate: '' }, now), 'birthDate');
});

test('under 16 can’t join; 16 and 17 need a guardian', () => {
  assert.equal(checkSignup({ ...ok, birthDate: '2012-01-01' }, now), 'tooYoung');
  assert.equal(needsGuardian(17), true);
  assert.equal(needsGuardian(18), false);
  assert.equal(checkSignup({ ...ok, birthDate: '2009-01-01' }, now), 'guardian');
  assert.equal(checkSignup({ ...ok, birthDate: '2009-01-01', guardianOk: true }, now), null);
});

test('the robot box page carries the site key safely and the right language', () => {
  const page = captchaPage('</script><b>', { dark: true, lang: 'yue', background: '#000' });
  assert.ok(!page.includes('</script><b>'));
  assert.ok(page.includes('hl=zh-HK'));
});

test('only well-formed messages from the box count', () => {
  assert.deepEqual(readCaptchaMessage('{"type":"token","token":"abc"}'), { type: 'token', token: 'abc' });
  assert.deepEqual(readCaptchaMessage('{"type":"expired"}'), { type: 'expired' });
  assert.equal(readCaptchaMessage('{"type":"token","token":""}'), null);
  assert.equal(readCaptchaMessage('hello'), null);
});

test('links out of the box leave the app', () => {
  const site = 'https://momento.hexarch.org';
  assert.equal(staysInCaptcha(`${site}/`, site), true);
  assert.equal(staysInCaptcha('https://www.google.com/recaptcha/api2/anchor?k=1', site), true);
  assert.equal(staysInCaptcha('https://www.google.com/intl/en/policies/privacy/', site), false);
  assert.equal(staysInCaptcha(`${site}/albums`, site), false);
  assert.equal(staysInCaptcha('https://momento.hexarch.org.evil.example/', site), false);
});

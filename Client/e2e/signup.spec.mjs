// Signing up with an email and password (Server: services/signupService.js): the form, then the 6-digit code from the email,
// then in. An address that already has an account gets the very same screens, so the page never says who has one.
// Google's robot box is stood in for by a button; everything else is the real site and API. Desktop and phone.
import { pickBirth } from './pick-birth.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

const run = (f) => path.join(path.dirname(fileURLToPath(import.meta.url)), '.run', f);
const seed = () => JSON.parse(fs.readFileSync(run('seed.json'), 'utf8'));
const codes = () => { try { return JSON.parse(fs.readFileSync(run('codes.json'), 'utf8')); } catch { return {}; } };
const PASS = 'My-own-password-7';

async function open(page, to = '/?login=1&signup=1') {
  await page.addInitScript(() => { try { localStorage.setItem('momento-dev', '0'); localStorage.setItem('momento-lang', 'en'); } catch (e) {} });
  await page.route('**/recaptcha/api.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: `
    window.grecaptcha = { reset() {}, render(id, o) { const b = document.createElement('button'); b.type = 'button'; b.id = 'robot'; b.textContent = 'I am not a robot'; b.onclick = () => o.callback('ok'); document.getElementById(id).append(b); return 0; } };
    window.__momentoRecaptchaReady();` }));
  await page.goto(to);
  await expect(page.locator('#authDialog[open]')).toBeVisible();
}
async function fill(page, email) {
  await page.locator('#authForm [name="name"]').fill('Nora New');
  await pickBirth(page, page.locator('#authForm'), '1994-05-06');
  await page.locator('#authForm [name="email"]').fill(email);
  await page.locator('#authForm [name="password"]').fill(PASS);
  await page.locator('#authSubmit').click();
  await page.locator('#robot').click();
  await expect(page.locator('#deviceStep')).toBeVisible();
}
const type = async (page, code) => { await page.locator('#deviceOtp input').first().click(); await page.keyboard.type(code); await page.locator('#deviceAction').click(); };

test('a new person signs up with the code from the email', async ({ page }, info) => {
  const email = `nora-${info.project.name}-${info.retry}@example.invalid`, errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await fill(page, email);
  await expect(page.locator('#deviceTitle')).toHaveText('Check your email');
  await expect(page.locator('#deviceHelp')).toContainText(email);
  expect((await page.request.get(`${seed().api}/api/auth/me`)).status() === 401 || !(await (await page.request.get(`${seed().api}/api/auth/me`)).json()).user, 'nobody is logged in before the code').toBe(true);
  await expect.poll(() => codes()[email]).toMatch(/^\d{6}$/);
  const code = codes()[email], wrong = code === '111111' ? '222222' : '111111';
  await type(page, wrong);
  await expect(page.locator('#deviceError')).toHaveText('That code isn’t right. Check the email and try again.');
  await type(page, code);
  const lang = page.getByRole('dialog').filter({ hasText: 'language' }).getByRole('button').first();
  await Promise.race([lang.click({ timeout: 15000 }).catch(() => {}), page.waitForURL(/\/albums/, { timeout: 15000 }).catch(() => {})]);
  if (!/\/albums/.test(page.url())) await page.keyboard.press('Enter');
  await page.waitForURL(/\/albums/);
  const me = await (await page.request.get(`${seed().api}/api/auth/me`)).json();
  expect([me.user?.email, me.user?.emailVerified]).toEqual([email, true]);
  expect(errors, 'no script errors on the page').toEqual([]);
});

test('an email that already has an account gets the same screens', async ({ page }) => {
  await open(page);
  await fill(page, seed().host);
  await expect(page.locator('#deviceTitle')).toHaveText('Check your email');
  await expect(page.locator('#deviceHelp')).toContainText(seed().host);
  await type(page, '123456');
  await expect(page.locator('#deviceError')).toHaveText('That code isn’t right. Check the email and try again.');
});

test('closing the page before the code: logging in asks for it, and another email can be used', async ({ page }, info) => {
  const email = `later-${info.project.name}-${info.retry}@example.invalid`;
  await open(page);
  await fill(page, email);
  await expect.poll(() => codes()[email]).toMatch(/^\d{6}$/);
  await page.goto('/?login=1');
  await expect(page.locator('#authDialog[open]')).toBeVisible();
  await page.locator('#authForm [name="email"]').fill(email);
  await page.locator('#authForm [name="password"]').fill(PASS);
  await page.locator('#authSubmit').click();
  await expect(page.locator('#deviceTitle')).toHaveText('Check your email');
  await expect(page.locator('#deviceOtp input').first()).toBeVisible();
  await page.locator('#deviceBack').click();
  await expect(page.locator('#deviceStep')).toBeHidden();
  await expect(page.locator('#authForm [name="email"]')).toBeVisible();
});

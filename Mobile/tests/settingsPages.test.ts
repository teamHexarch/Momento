import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isSection, resumeSteps, SECTIONS } from '../src/settings/sections.ts';

// Audit #2, Issue 19: Settings is a few pages, each opened from the Settings tab, rather than one long list
const root = path.join(import.meta.dirname, '..');

test('Settings has its five pages, in order, and nothing else opens as one', () => {
  assert.deepEqual([...SECTIONS], ['account', 'permissions', 'accessibility', 'storage', 'help']);
  assert.equal(isSection('account'), true);
  assert.equal(isSection('profile'), false);
  assert.equal(isSection(undefined), false);
});

test('every page shows something, and says what it is', () => {
  const pages = fs.readFileSync(path.join(root, 'src/settings/Pages.tsx'), 'utf8');
  for (const s of SECTIONS) {
    assert.match(pages, new RegExp(String.raw`\n    ${s}: \{ title: t\('`), `${s} has a name on the Settings tab`);
    assert.match(pages, new RegExp(String.raw`case '${s}': return <`), `${s} has a page`);
  }
});

test('Log out and the accounts on this phone (switching) live in Account Details, not on the Settings tab', () => {
  const tab = fs.readFileSync(path.join(root, 'src/app/(tabs)/settings.tsx'), 'utf8');
  const pages = fs.readFileSync(path.join(root, 'src/settings/Pages.tsx'), 'utf8');
  const leave = fs.readFileSync(path.join(root, 'src/settings/Leave.tsx'), 'utf8');
  assert.doesNotMatch(tab, /Log out|Log Out|<Leave|<Accounts/);
  assert.match(pages, /<Accounts \/>/);
  assert.match(pages, /<Leave \/>/);
  assert.match(leave, /t\('Log out'\)/);
});

test('after a restart for Arabic or Urdu, a Settings page opens over the Settings tab', () => {
  assert.deepEqual(resumeSteps('/settings/accessibility'), ['/settings', '/settings/accessibility']);
  assert.deepEqual(resumeSteps('/settings'), ['/settings']);
  assert.deepEqual(resumeSteps('/settings/nothing'), ['/settings/nothing']);
  assert.deepEqual(resumeSteps('/albums'), ['/albums']);
});

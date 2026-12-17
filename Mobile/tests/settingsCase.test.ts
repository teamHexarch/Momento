import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Audit #2, Issue 20: Settings' headings and labels were in sentence case ("Your details", "Logged in on"). They are in
// title case: every word capitalised except articles, short joining words and short prepositions in the middle
// ("Permissions on This Device", "Light or Dark"); a preposition that belongs to its verb is part of it ("Logged In On").
const root = path.join(import.meta.dirname, '..');
const MINOR = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'to', 'up', 'via']);
const PHRASAL = new Set(['logged', 'log', 'sign', 'signed']);

function badWords(phrase: string): string[] {
  const words = phrase.split(/\s+/).map((w) => w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '')).filter(Boolean);
  return words.filter((w, i) => {
    const upper = w[0] === w[0].toUpperCase();
    const ends = i === 0 || i === words.length - 1;
    if (ends || !MINOR.has(w.toLowerCase())) return !upper;
    return PHRASAL.has(words[i - 1].toLowerCase()) ? !upper : upper;
  });
}

/** Section headings, sub-headings, row and switch labels and menu items in the Settings tab's files (NearbyWatch only toasts) */
function settingsLabels(): string[] {
  const files = [path.join(root, 'src/app/(tabs)/settings.tsx'),
    ...fs.readdirSync(path.join(root, 'src/settings')).filter((f) => f.endsWith('.tsx') && f !== 'NearbyWatch.tsx').map((f) => path.join(root, 'src/settings', f))];
  const found: string[] = [];
  const s = String.raw`t\('((?:\\.|[^'])*)'\)`;
  const patterns = [
    new RegExp(String.raw`<(?:Section|Row|SwitchRow)\b[^<>]*?\btitle=\{${s}`, 'g'),
    new RegExp(String.raw`accessibilityRole="header">\{${s}\}`, 'g'),
    new RegExp(String.raw`styles\.title\}>\{${s}\}`, 'g'),
    new RegExp(String.raw`\blabel: ${s}`, 'g'),
    // the Settings pages' names (Pages.tsx: account: { title: t('Account Details'), … })
    new RegExp(String.raw`\btitle: ${s}, icon:`, 'g'),
    // [key, (icon,) title, …] rows
    new RegExp(String.raw`\[\s*'\w+',\s*(?:'\w+',\s*)?${s}`, 'g'),
  ];
  for (const f of files) {
    const code = fs.readFileSync(f, 'utf8');
    for (const p of patterns) for (const m of code.matchAll(p)) found.push(m[1].replace(/\\(['\\])/g, '$1'));
  }
  return found;
}

test('the rule matches the audit’s examples', () => {
  for (const ok of ['Your Details', 'Logged In On', 'Email Me When', 'Permissions on This Device', 'Light or Dark', 'Space on This Device', 'Friend Groups'])
    assert.deepEqual(badWords(ok), [], ok);
  for (const bad of ['Your details', 'Logged in on', 'Permissions On This Device', 'Light Or Dark', 'Space on this device'])
    assert.notDeepEqual(badWords(bad), [], bad);
});

test('every Settings heading and label is in title case', () => {
  const labels = settingsLabels();
  assert.ok(labels.length > 20, `found only ${labels.length} labels: is the scan still finding them?`);
  for (const l of ['Your Details', 'Logged In On', 'Email Me When', 'Permissions on This Device', 'Light or Dark', 'Space on This Device',
    'Account Details', 'Accessibility', 'Switch Account', 'Log Out'])
    assert.ok(labels.includes(l), `${l} not found`);
  const wrong = labels.filter((l) => badWords(l).length).map((l) => `${l} (${badWords(l).join(', ')})`);
  assert.deepEqual(wrong, []);
});

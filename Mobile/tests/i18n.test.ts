import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Audit #1, Issue 5: other languages showed English words, and sentences half in each. Every phrase the app shows
// must have a translation in all 11 languages, with the same placeholders as the English.
const root = path.join(import.meta.dirname, '..');
const LANGS = ['zh', 'hi', 'es', 'ar', 'fr', 'bn', 'pt', 'ru', 'ur', 'yue', 'id'];

function phrasesInCode(): Set<string> {
  const used = new Set<string>();
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'generated') walk(p); continue; }
      if (!/\.(tsx?|jsx?)$/.test(e.name)) continue;
      for (const m of fs.readFileSync(p, 'utf8').matchAll(/\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) used.add(m[2].replace(/\\(['"\\])/g, '$1'));
    }
  };
  walk(path.join(root, 'src'));
  return used;
}

const marks = (s: string) => (s.match(/%\d|\$\d|\{\d+\}/g) || []).sort().join(' ');

test('every phrase the app shows is translated into every language', () => {
  const used = phrasesInCode();
  assert.ok(used.size > 500, `found only ${used.size} phrases: is the scan still finding t('…')?`);
  for (const lang of LANGS) {
    const dict = JSON.parse(fs.readFileSync(path.join(root, 'src/i18n/generated', `${lang}.json`), 'utf8')) as Record<string, string>;
    const missing = [...used].filter((en) => typeof dict[en] !== 'string' || !dict[en].trim());
    assert.deepEqual(missing, [], `${lang} is missing ${missing.length} phrases (run npm run i18n, see i18n-src/MISSING.md)`);
    const broken = [...used].filter((en) => marks(dict[en]) !== marks(en));
    assert.deepEqual(broken, [], `${lang} has phrases whose placeholders don't match the English`);
  }
});

test('the list of untranslated phrases is empty', () => {
  const list = fs.readFileSync(path.join(root, 'i18n-src/MISSING.md'), 'utf8');
  assert.equal(list.split('\n').filter((l) => l.startsWith('- ')).length, 0);
});

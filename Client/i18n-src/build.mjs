// Builds assets/i18n/<code>.js (one file per language, loaded by assets/i18n.js) from the phrase files in
// this folder. Run it after changing any of them:   node i18n-src/build.mjs
//
// Each phrase file exports rows of  'English': [zh, hi, es, ar, fr, bn, pt, ru, ur, yue, id].
// Placeholders (see assets/i18n.js): %1 %2 numbers, {0} {1} tags inside a sentence, $1 $2 filled-in words.
// Every translation has to keep the same placeholders as its English, or the build stops and says where.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LANGS = ['zh', 'hi', 'es', 'ar', 'fr', 'bn', 'pt', 'ru', 'ur', 'yue', 'id'];
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, '..', 'public', 'assets', 'i18n');

const files = fs.readdirSync(here).filter((f) => f.endsWith('.mjs') && f !== 'build.mjs').sort();
const all = {}, problems = [];
const marks = (s) => (s.match(/%\d|\{\d+\}|\$\d/g) || []).sort().join(' ');
// Letters from another language's script slipping in (a Devanagari letter in Bengali, Cyrillic in Spanish…)
const SCRIPT = { han: /\p{Script=Han}/u, deva: /\p{Script=Devanagari}/u, beng: /\p{Script=Bengali}/u, arab: /\p{Script=Arabic}/u, cyr: /\p{Script=Cyrillic}/u };
const OWN = { zh: 'han', hi: 'deva', ar: 'arab', bn: 'beng', ru: 'cyr', ur: 'arab', yue: 'han' };
const foreign = (code, t) => Object.entries(SCRIPT).filter(([name, re]) => name !== OWN[code] && re.test(t)).map(([name]) => name);
for (const f of files) {
  const rows = (await import(pathToFileURL(path.join(here, f)).href)).default;
  for (const [en, tr] of Object.entries(rows)) {
    if (all[en]) problems.push(`${f}: "${en}" is also in another file`);
    if (!Array.isArray(tr) || tr.length !== LANGS.length) { problems.push(`${f}: "${en}" has ${tr?.length} translations, needs ${LANGS.length}`); continue; }
    tr.forEach((t, i) => {
      if (typeof t !== 'string' || !t.trim()) problems.push(`${f}: "${en}" is empty in ${LANGS[i]}`);
      else if (marks(t) !== marks(en)) problems.push(`${f}: "${en}" in ${LANGS[i]} has placeholders [${marks(t)}], English has [${marks(en)}]`);
      else if (foreign(LANGS[i], t).length) problems.push(`${f}: "${en}" in ${LANGS[i]} has ${foreign(LANGS[i], t)} letters: ${t}`);
    });
    all[en] = tr;
  }
}
// The short phrases kept inside assets/i18n.js (the table D) obey the same rules: eleven translations, same placeholders,
// and a phrase may not also be in a phrase file (two tables answering for one English text hide mistakes)
const inline = fs.readFileSync(path.join(here, '..', 'public', 'assets', 'i18n.js'), 'utf8');
const inlineKeys = new Set();
for (const m of inline.matchAll(/^\s*'((?:[^'\\]|\\.)*)':\s*(\[.*\]),?\s*$/gm)) {
  const en = m[1].replace(/\\'/g, "'");
  let tr; try { tr = new Function('return ' + m[2])(); } catch { problems.push(`assets/i18n.js: the row for "${en}" can't be read`); continue; }
  if (!Array.isArray(tr) || tr.length !== LANGS.length) { problems.push(`assets/i18n.js: "${en}" has ${tr?.length} translations, needs ${LANGS.length}`); continue; }
  tr.forEach((t, i) => { if (typeof t !== 'string' || !t.trim()) problems.push(`assets/i18n.js: "${en}" is empty in ${LANGS[i]}`); else if (marks(t) !== marks(en)) problems.push(`assets/i18n.js: "${en}" in ${LANGS[i]} has placeholders [${marks(t)}], English has [${marks(en)}]`); });
  inlineKeys.add(en);
  if (all[en]) problems.push(`assets/i18n.js: "${en}" is also in a phrase file`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

// ---- Splitting by page (faster load): a visitor's page downloads <code>.js (shared phrases) plus only the chunks
// its page needs (assets/i18n.js picks them). A phrase in a page's chunk that is also used by another page's code,
// or by shared code, moves to <code>.js, so nothing a page shows goes untranslated by the split.
const root = path.join(here, '..');
const PAGE_OF = { 'home.mjs': 'home', 'albums.mjs': 'albums', 'emoji.mjs': 'albums', 'settings.mjs': 'settings', 'social.mjs': 'social', 'privacy.mjs': 'privacy', 'legal.mjs': 'legal' };
const GROUPS = {
  home: ['src/page-scripts/home.js', 'src/components/home', 'src/app/(home)'],
  albums: ['src/page-scripts/albums.js', 'src/page-scripts/emoji.js', 'src/components/albums', 'public/assets/album-settings.js', 'public/assets/event-albums.js', 'src/app/(albums)'],
  settings: ['src/page-scripts/settings.js', 'src/components/settings', 'src/app/(settings)'],
  social: ['src/page-scripts/events.js', 'src/components/events', 'src/app/(events)'],
  privacy: ['src/components/privacy', 'src/app/(privacy)', 'src/components/terms', 'src/app/(terms)'],
  legal: ['src/components/privacy', 'src/app/(privacy)', 'src/components/terms', 'src/app/(terms)'],
};
const walk = (p) => { const f = path.join(root, p); if (!fs.existsSync(f)) return []; const st = fs.statSync(f);
  return st.isFile() ? [f] : fs.readdirSync(f).flatMap((n) => walk(path.join(p, n))); };
const norm = (t) => t.replace(/&apos;|&#39;|&#x27;|[’‘']/g, "'").replace(/&quot;|[“”]/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const sources = [...walk('src'), ...walk('public/assets').filter((f) => /\.(js|css)$/.test(f) && !f.includes(`${path.sep}i18n`))]
  .filter((f) => /\.(js|ts|tsx|jsx)$/.test(f)).map((f) => [path.relative(root, f).split(path.sep).join('/'), norm(fs.readFileSync(f, 'utf8'))]);
const ownerOf = (rel) => Object.entries(GROUPS).filter(([, g]) => g.some((x) => rel === x || rel.startsWith(x + '/'))).map(([k]) => k);
const usedOutside = (en, own) => {
  const parts = norm(en).split(/%\d|\{\d+\}|\$\d/).map((x) => x.trim()).filter((x) => x.length >= 3).sort((a, b) => b.length - a.length);
  const needle = parts[0]; if (!needle) return false;
  return sources.some(([rel, text]) => !ownerOf(rel).includes(own) && text.includes(needle));
};
const phraseChunk = {};
for (const f of files) {
  const own = PAGE_OF[f]; if (!own) continue;
  const rows = (await import(pathToFileURL(path.join(here, f)).href)).default;
  for (const en of Object.keys(rows)) phraseChunk[en] = usedOutside(en, own) ? '' : own;
}
const chunkNames = [...new Set(Object.values(PAGE_OF))];
for (const f of fs.readdirSync(outDir)) fs.unlinkSync(path.join(outDir, f));
const sizes = {};
LANGS.forEach((code, i) => {
  const parts = { '': {} }; chunkNames.forEach((c) => { parts[c] = {}; });
  for (const [en, tr] of Object.entries(all)) parts[phraseChunk[en] ?? ''][en] = tr[i];
  for (const [chunk, map] of Object.entries(parts)) {
    if (chunk && !Object.keys(map).length) continue;
    const text = `/* Generated by i18n-src/build.mjs from the phrase files in i18n-src/. Edit those, then run the build. */\n` +
      `Momento.i18n.add(${JSON.stringify(map, null, 0).replace(/","/g, '",\n"')});\n`;
    fs.writeFileSync(path.join(outDir, chunk ? `${code}.${chunk}.js` : `${code}.js`), text);
    if (code === 'es') sizes[chunk || 'shared'] = Math.round(text.length / 1024) + ' KB';
  }
});
// A language may not be missing a phrase that English has: every language's files must answer for every English phrase
// (the split above puts each phrase in exactly one piece; this proves it for every language, so a gap can't ship)
{
  const expect = new Set(Object.keys(all));
  for (const code of LANGS) {
    const have = new Set();
    for (const f of fs.readdirSync(outDir).filter((f) => f === `${code}.js` || f.startsWith(`${code}.`))) {
      const text = fs.readFileSync(path.join(outDir, f), 'utf8');
      let got; new Function('Momento', text)({ i18n: { add: (o) => { got = o; } } });
      for (const k of Object.keys(got || {})) have.add(k);
    }
    const missing = [...expect].filter((k) => !have.has(k));
    if (missing.length) { console.error(`${code} is missing ${missing.length} phrase(s) English has, e.g. "${missing[0]}"`); process.exit(1); }
  }
}
console.log(`${Object.keys(all).length} phrases × ${LANGS.length} languages from ${files.join(', ')}`);
console.log('Spanish pieces:', JSON.stringify(sizes));

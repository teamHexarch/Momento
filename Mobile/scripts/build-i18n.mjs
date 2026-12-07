// Builds src/i18n/generated/<code>.json for the app from the website's phrase files (Client/i18n-src/*.mjs) and the
// app's own (i18n-src/*.mjs, same format):   node scripts/build-i18n.mjs
//
// Only phrases the app's code uses are kept: every t('…') with a plain string in src/. A phrase with no
// translation yet is listed in i18n-src/MISSING.md and shows in English until someone adds it to i18n-src/app.mjs.
// Placeholders: %1 %2 numbers, $1 $2 filled-in words. Every translation must keep the same ones as its English.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LANGS = ['zh', 'hi', 'es', 'ar', 'fr', 'bn', 'pt', 'ru', 'ur', 'yue', 'id'];
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const sources = [path.join(root, '..', 'Client', 'i18n-src'), path.join(root, 'i18n-src')];
const outDir = path.join(root, 'src', 'i18n', 'generated');

const marks = (s) => (s.match(/%\d|\$\d|\{\d+\}/g) || []).sort().join(' ');
const all = new Map();
const problems = [];
for (const dir of sources) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.mjs') && n !== 'build.mjs').sort()) {
    const rows = (await import(pathToFileURL(path.join(dir, f)).href)).default;
    for (const [en, tr] of Object.entries(rows)) {
      if (!Array.isArray(tr) || tr.length !== LANGS.length) { problems.push(`${f}: "${en}" has ${tr?.length} translations, needs ${LANGS.length}`); continue; }
      tr.forEach((t, i) => { if (marks(t) !== marks(en)) problems.push(`${f}: "${en}" in ${LANGS[i]} has [${marks(t)}], English has [${marks(en)}]`); });
      all.set(en, tr); // the app's own file comes last, so it can correct a website phrase for the app
    }
  }
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

// Every t('…') in the app's code
const used = new Set();
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'generated') walk(p); continue; }
    if (!/\.(tsx?|jsx?)$/.test(e.name)) continue;
    const code = fs.readFileSync(p, 'utf8');
    for (const m of code.matchAll(/\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) used.add(m[2].replace(/\\(['"\\])/g, '$1'));
  }
};
walk(path.join(root, 'src'));

fs.mkdirSync(outDir, { recursive: true });
const missing = [...used].filter((en) => !all.has(en)).sort();
LANGS.forEach((code, i) => {
  const dict = {};
  for (const en of [...used].sort()) if (all.has(en)) dict[en] = all.get(en)[i];
  fs.writeFileSync(path.join(outDir, `${code}.json`), JSON.stringify(dict, null, 0) + '\n');
});
fs.writeFileSync(path.join(root, 'i18n-src', 'MISSING.md'),
  `# Phrases the app shows in English for now\n\nAdd each one to \`i18n-src/app.mjs\` (English: [${LANGS.join(', ')}]), ` +
  `then run \`npm run i18n\`.\n\n${missing.map((m) => `- ${m}`).join('\n')}\n`);
console.log(`i18n: ${used.size} phrases used, ${used.size - missing.length} translated, ${missing.length} still English (i18n-src/MISSING.md)`);

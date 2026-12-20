import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { flowOffset, MIRRORED_ICONS, scrollFor } from '../src/ui/direction.ts';
import { dateLocale } from '../src/i18n/locale.ts';

// Audit #2, Issue 23: in Arabic and Urdu the whole app mirrors, as Android does, and it has to do so everywhere
const root = path.join(import.meta.dirname, '..');

const SIDED = /\b(marginLeft|marginRight|paddingLeft|paddingRight|borderLeftWidth|borderRightWidth|borderLeftColor|borderRightColor|borderTopLeftRadius|borderTopRightRadius|borderBottomLeftRadius|borderBottomRightRadius|left|right)\s*:\s*([^,}\]]+)/g;
const OTHER: Record<string, string> = {
  marginLeft: 'marginRight', paddingLeft: 'paddingRight', borderLeftWidth: 'borderRightWidth', borderLeftColor: 'borderRightColor',
  borderTopLeftRadius: 'borderTopRightRadius', borderBottomLeftRadius: 'borderBottomRightRadius', left: 'right',
};
for (const [a, b] of Object.entries(OTHER)) OTHER[b] = a;

/**
 * Where left and right really mean the screen's left and right, or belong to someone else's work. Each entry is a
 * piece of the line, and why
 */
const ALLOWED: Record<string, [string, string][]> = {
  // measured on the screen, from its left (see the comments there)
  'src/ui/Menu.tsx': [['let place = { left: 0', 'a place on the screen, given as SCREEN_LEFT below'], ['      left: Math.min(', 'the same']],
  'src/ui/Segmented.tsx': [["I18nManager.isRTL ? { right: 0 } : { left: 0 }", 'the pill is placed from the left in both directions']],
  'src/ui/TabBar.tsx': [['I18nManager.isRTL ? { right: 0 } : { left: 0 }', 'the pill is placed from the left in both directions']],
  'src/ui/Backdrop.tsx': [["canvas: { position: 'absolute', left: 0, top: 0", 'a picture of the page, inside a left-to-right box']],
  // the Events globe and map are being rewritten elsewhere; with Android's swap these already mirror
  'src/events/globe/Globe.tsx': [['I18nManager.isRTL ? { right: 0 } : { left: 0 }', 'markers placed from the left, as Segmented']],
  'src/events/EventsMap.tsx': [['padding: { top: 56, bottom: 72, left: 36, right: 36 }', 'MapLibre camera padding, not a style'],
    ['attributionPosition={{ bottom: 6, left: 8 }}', 'MapLibre, not a style'], ["controls: { position: 'absolute', top: space[3], right: space[3]", 'mirrors (Android swaps it)'],
    ["live: { position: 'absolute', top: 3, right: 3", 'mirrors (Android swaps it)'], ['{ marginLeft: i ? -14 : 0', 'mirrors (Android swaps it)'], ['borderTopLeftRadius: d / 2', 'a quarter disc']],
  'src/events/EventsGlobe.tsx': [["controls: { position: 'absolute', top: space[3], right: space[3]", 'mirrors (Android swaps it)'], ["credit: { position: 'absolute', left: space[3]", 'mirrors (Android swaps it)']],
  // the bin's tiles are another change's; with Android's swap these already mirror
  'src/app/bin.tsx': [["tick: { position: 'absolute', top: 6, right: 6", 'mirrors (Android swaps it)'], ["until: { position: 'absolute', bottom: 4, left: 6", 'mirrors (Android swaps it)']],
  // the home page's pictures: names of the sides they come from, not styles
  'src/home/Hero.tsx': [['right: true', 'data'], ['right: false', 'data'], ['p.right ?', 'data']],
  'src/home/StepArt.tsx': [["left: '4%'", 'data, used as start'], ["left: '31%'", 'data, used as start'], ["left: '57%'", 'data, used as start']],
};

/** Every left or right in a style that isn't mirrored by intent, as "file:line: text" */
function sided(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'generated') walk(p); continue; }
      if (!/\.tsx?$/.test(e.name) || e.name === 'shader.ts') continue;
      const rel = path.relative(root, p).split(path.sep).join('/');
      fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
        const code = line.trim();
        if (code.startsWith('//') || code.startsWith('*') || code.startsWith('/*')) return;
        const found = [...line.matchAll(SIDED)].filter((m) => !m[2].trim().startsWith('{'));
        const value = new Map(found.map((m) => [m[1], m[2].trim()]));
        // left and right alike (left: 0, right: 0) can't be the wrong way round
        const odd = found.some((m) => value.get(OTHER[m[1]]) !== m[2].trim()) || /textAlign:\s*'(left|right)'/.test(line);
        if (!odd) return;
        if ((ALLOWED[rel] ?? []).some(([piece]) => line.includes(piece))) return;
        out.push(`${rel}:${i + 1}: ${code}`);
      });
    }
  };
  walk(path.join(root, 'src'));
  return out;
}

test('styles say start and end, not left and right, so they mirror in Arabic and Urdu', () => {
  assert.deepEqual(sided(), [], 'use start/end (marginStart, paddingEnd, borderTopStartRadius…), or add it to ALLOWED with the reason');
});

test('arrows turn round right to left; other icons don’t', () => {
  for (const name of ['back', 'forward', 'logout', 'enter']) assert.ok(MIRRORED_ICONS.has(name), name);
  for (const name of ['trash', 'bookmark', 'download', 'upload', 'check', 'refresh']) assert.ok(!MIRRORED_ICONS.has(name), name);
  // nothing turns an arrow round by hand any more, which would turn it back
  for (const f of ['src/app/how-it-works.tsx', 'src/ui/SlideToConfirm.tsx']) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /rtl \? 'back'|styles\.mirror/, f);
  }
});

test('a horizontal list right to left counts from its right end, as React Native’s lists do', () => {
  // 5 photos 400 wide: right to left the first is at x = 1600
  assert.equal(flowOffset(1600, 2000, 400, true), 0);
  assert.equal(flowOffset(0, 2000, 400, true), 1600);
  assert.equal(flowOffset(800, 2000, 400, false), 800);
  assert.equal(scrollFor(400, 2000, 400, true), 1200);
  assert.equal(scrollFor(-50, 2000, 400, false), 0);
  assert.equal(flowOffset(scrollFor(700, 2000, 400, true), 2000, 400, true), 700);
});

test('dates are written in the app’s language, in the phone’s style when it speaks it, with 0 to 9', () => {
  assert.equal(dateLocale('ar', ['en-GB']), 'ar-u-nu-latn');
  assert.equal(dateLocale('ar', ['ar-EG', 'en-GB']), 'ar-EG-u-nu-latn');
  assert.equal(dateLocale('en', ['en-GB']), 'en-GB-u-nu-latn');
  assert.equal(dateLocale('en', ['fr-FR']), 'en-u-nu-latn');
  assert.equal(dateLocale('ur', ['ur-IN-u-nu-arabext']), 'ur-IN-u-nu-latn');
  assert.equal(dateLocale('yue', ['zh-Hant-HK']), 'zh-Hant-HK-u-nu-latn');
  assert.equal(dateLocale('yue', ['zh-CN']), 'zh-HK-u-nu-latn');
  assert.equal(dateLocale('zh', ['zh-HK']), 'zh-CN-u-nu-latn');
  for (const tag of [dateLocale('ar', []), dateLocale('bn', ['bn-BD']), dateLocale('yue', [])]) {
    assert.doesNotThrow(() => new Date(2026, 11, 12).toLocaleDateString(tag, { day: 'numeric', month: 'short' }), tag);
  }
  assert.match(new Date(2026, 11, 12).toLocaleDateString(dateLocale('ar', []), { day: 'numeric' }), /12/);
});

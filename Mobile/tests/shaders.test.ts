import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { GLASS, LENS, WATER, WATER_PALETTE } from '../src/ui/glass/shaders.ts';
import { dockLook, lensLook, NO_DOCK, NO_TRACK, railLook } from '../src/ui/glass/lens.ts';
import { glassUniforms, rgba } from '../src/ui/glass/material.ts';
import { moonlight, shore } from '../src/theme/tokens.ts';

// canvaskit-wasm comes with @shopify/react-native-skia: the same shader language as on the phone
const require = createRequire(import.meta.url);
const init = require('canvaskit-wasm/bin/full/canvaskit.js');
const kit = await init({ locateFile: (f: string) => path.join(path.dirname(require.resolve('canvaskit-wasm/bin/full/canvaskit.js')), f) });

function compile(source: string) {
  let error = '';
  const effect = kit.RuntimeEffect.Make(source, (e: string) => { error = e; });
  assert.ok(effect, error);
  return effect;
}

/** Every uniform the shader declares, filled, in its order */
function check(effect: ReturnType<typeof compile>, values: Record<string, number | number[]>) {
  const names = Array.from({ length: effect.getUniformCount() }, (_, i) => effect.getUniformName(i));
  assert.deepEqual(Object.keys(values).sort(), [...names].sort());
  assert.equal(names.flatMap((n) => values[n]).length, effect.getUniformFloatCount());
}

test('the water shader compiles and gets every value', () => {
  const effect = compile(WATER);
  for (const p of Object.values(WATER_PALETTE)) {
    check(effect, {
      res: [80, 170], px: 2.6, t: 20, leakA: p.leakA, leakB: p.leakB, causticAmt: p.causticAmt, moon: p.moon,
      cPaper: rgba(p.cPaper).slice(0, 3), cTray: rgba(p.cTray).slice(0, 3), cLight: rgba(p.cLight).slice(0, 3),
      cLeakA: rgba(p.cLeakA).slice(0, 3), cLeakB: rgba(p.cLeakB).slice(0, 3),
    });
  }
});

test('the glass shader compiles, and every kind of glass fills it', () => {
  const effect = compile(GLASS);
  for (const c of [shore, moonlight]) {
    for (const variant of ['clear', 'primary', 'tinted', 'danger', 'menu', 'bar', 'card'] as const) {
      // what it looks through, and where, is given as the pane stands (GlassSurface)
      const seen = { uScene: 1, uOrigin: [12, 300], uTexScale: 0.2, uTexSize: [80, 170] };
      check(effect, { ...glassUniforms({ variant, c, surface: c.ground, width: 160, height: 44, radius: 999, px: 1 / 3 }).shader, ...seen });
    }
  }
});

test('the tab lens compiles, and the theme and the bar fill it', () => {
  const effect = compile(LENS);
  for (const c of [shore, moonlight]) {
    // where it is and how open, as the tab bar gives them each frame
    for (const dock of [NO_DOCK, { ...NO_DOCK, ...dockLook(c, [17, 17, 380, 60], [207, 23, 26], 26) }]) check(effect, {
      ...dock, ...lensLook(c, 1 / 3), uWater: 1, uOrigin: [0, 700], uTexScale: 0.2, uTexSize: [80, 170],
      uRow: [22, 22], uLabelScale: 3, uCenter: [100, 47], uHalf: [40, 30], uOpen: 1, uSize: [424, 124], ...NO_TRACK, ...railLook(c),
    });
  }
});

test('no warm orange is left in the night colours', () => {
  const colours = JSON.stringify(moonlight).match(/#[0-9A-F]{6}\b/gi)!;
  for (const hex of colours) {
    const [r, g, b] = rgba(hex);
    const max = Math.max(r, g, b), chroma = max - Math.min(r, g, b);
    if (chroma < 0.12 || max !== r) continue;
    const hue = ((60 * (g - b)) / chroma + 360) % 360;
    assert.ok(hue < 8 || hue > 70, `${hex} is orange (hue ${Math.round(hue)})`);
  }
});

test('colours are read like CSS', () => {
  assert.deepEqual(rgba('#FFF'), [1, 1, 1, 1]);
  assert.deepEqual(rgba('rgba(255,0,0,0.5)'), [1, 0, 0, 0.5]);
});

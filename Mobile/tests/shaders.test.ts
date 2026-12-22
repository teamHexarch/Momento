import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { BEACH, BEACH_PALETTE } from '../src/home/beach.ts';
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

test('the opening’s beach compiles and gets every value, by day and by night', () => {
  const effect = compile(BEACH);
  for (const p of Object.values(BEACH_PALETTE)) {
    check(effect, { res: [402, 874], tide: 0.5, t: 1, cSand: rgba(p.cSand).slice(0, 3), cWet: rgba(p.cWet).slice(0, 3), cFoam: rgba(p.cFoam).slice(0, 3) });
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

test('the lens at rest on an option shows its icon once: no coloured or dark copy along its rim', () => {
  const effect = compile(LENS);
  const names = Array.from({ length: effect.getUniformCount() }, (_, i) => effect.getUniformName(i));
  const picture = (draw: (k: { clear: (c: number[]) => void; drawRect: (r: number[], p: unknown) => void }) => void) => {
    const s = kit.MakeSurface(200, 200)!;
    draw(s.getCanvas());
    return s.makeImageSnapshot().makeShaderOptions(kit.TileMode.Decal, kit.TileMode.Decal, kit.FilterMode.Linear, kit.MipmapMode.None);
  };
  const water = picture((k) => k.clear([0.8, 0.85, 0.82, 1]));
  const none = picture((k) => k.clear([0, 0, 0, 0]));
  // an icon's bar across the middle of the option, high up, in the theme's dark green
  const bar = picture((k) => { const p = new kit.Paint(); p.setColor([0.08, 0.2, 0.18, 1]); k.clear([0, 0, 0, 0]); k.drawRect([60, 10, 96, 14], p); });
  for (const open of [1, 0.7, 0.4]) {
    const half = [39 * (1 + 0.12 * open), 25 * (1 + 0.35 * open)];
    const values: Record<string, number | number[]> = {
      ...NO_DOCK, ...lensLook(shore, 1), uWater: 1, uOrigin: [0, 0], uTexScale: 1, uTexSize: [200, 200],
      uRow: [22, 22], uLabelScale: 1, uCenter: [100, 47], uHalf: half, uOpen: open, uSize: [200, 124], ...NO_TRACK, ...railLook(shore),
    };
    const paint = new kit.Paint();
    paint.setShader(effect.makeShaderWithChildren(new Float32Array(names.flatMap((n) => values[n]!)), [water, bar, none]));
    const s = kit.MakeSurface(200, 124)!;
    s.getCanvas().clear([0.9, 0.94, 0.91, 1]);
    s.getCanvas().drawPaint(paint);
    const px = s.makeImageSnapshot().readPixels(0, 0, { width: 200, height: 124, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Unpremul, colorSpace: kit.ColorSpace.SRGB }) as Uint8Array;
    // inside the glass, in the eighth nearest its top and bottom
    for (const from of [47 - half[1]! + 1, 47 + half[1]! - 6]) for (let y = Math.ceil(from); y < from + 5; y++) for (let x = 85; x < 115; x++) {
      const [r, g, b] = [px[(y * 200 + x) * 4]!, px[(y * 200 + x) * 4 + 1]!, px[(y * 200 + x) * 4 + 2]!];
      assert.ok(r > 120 && g - r < 25 && b - r < 25, `open ${open} at ${x},${y}: ${r},${g},${b}`);
    }
  }
});

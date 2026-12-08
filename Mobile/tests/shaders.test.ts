import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { BACKDROP, GLASS } from '../src/ui/glass/shaders.ts';
import { glassUniforms, rgba } from '../src/ui/glass/material.ts';
import { glows, moonlight, shore } from '../src/theme/tokens.ts';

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

test('the backdrop shader compiles and gets every value', () => {
  check(compile(BACKDROP), {
    uPage: [390, 800], uScroll: 0, uScale: 2, uBase: rgba(shore.ground), uColor: glows.light.flatMap(rgba),
    uPlace: glows.places.flatMap((g) => [g.x, g.y, g.rx, g.ry]), uUntil: glows.places.map((g) => g.until),
  });
});

test('the glass shader compiles, and every kind of glass fills it', () => {
  const effect = compile(GLASS);
  for (const c of [shore, moonlight]) {
    for (const variant of ['clear', 'primary', 'tinted', 'danger', 'menu', 'bar'] as const) {
      check(effect, glassUniforms({ variant, c, surface: c.ground, width: 160, height: 44, radius: 999, px: 1 / 3 }).shader);
    }
  }
});

test('colours are read like CSS', () => {
  assert.deepEqual(rgba('#FFF'), [1, 1, 1, 1]);
  assert.deepEqual(rgba('rgba(255,0,0,0.5)'), [1, 0, 0, 0.5]);
});

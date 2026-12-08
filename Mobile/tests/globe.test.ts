import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { globeSizes, project, radiusForZoom, turn, unproject, zoomForRadius } from '../src/events/globe/math.ts';
import { GLOBE } from '../src/events/globe/shader.ts';
import { sunNow } from '../src/events/geo.ts';

const require = createRequire(import.meta.url);
const init = require('canvaskit-wasm/bin/full/canvaskit.js');
const kit = await init({ locateFile: (f: string) => path.join(path.dirname(require.resolve('canvaskit-wasm/bin/full/canvaskit.js')), f) });

const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);

test('a place and its spot on the globe agree both ways', () => {
  for (const [lat, lng, lat0, lng0] of [[-37.8, 145, -20, 130], [51.5, 0, 40, 20], [35, -179, 10, 170]]) {
    const p = project(lat, lng, lat0, lng0);
    assert.ok(p.z > 0);
    const back = unproject(p.x, p.y, lat0, lng0)!;
    near(back.lat, lat); near(back.lng, lng);
  }
  const front = project(10, 20, 10, 20);
  near(front.x, 0); near(front.y, 0); near(front.z, 1);
  assert.ok(project(-10, -160, 10, 20).z < 0);   // the far side
  assert.equal(unproject(1, 1, 0, 0), null);
});

test('turning takes the short way, and globe and map sizes match', () => {
  near(turn(170, -170), 20);
  near(turn(-170, 170), -20);
  near(zoomForRadius(radiusForZoom(3, -37), -37), 3);
  const s = globeSizes(360, 360);
  assert.ok(s.min < s.rest && s.rest < s.handoff);
});

const image = (file: string) => kit.MakeImageFromEncoded(readFileSync(new URL(`../assets/globe/${file}`, import.meta.url)));

/** Draws the globe as the phone does, and gives back its pixels */
function draw(look: { lat: number; lng: number }, sunAt: { lat: number; lng: number }, size = 400, radius = 156) {
  let error = '';
  const effect = kit.RuntimeEffect.Make(GLOBE, (e: string) => { error = e; });
  assert.ok(effect, error);
  const day = image('day.jpg'), night = image('night.jpg');
  const child = (img: typeof day) => img.makeShaderOptions(kit.TileMode.Repeat, kit.TileMode.Clamp, kit.FilterMode.Linear, kit.MipmapMode.None);
  const sun = project(sunAt.lat, sunAt.lng, look.lat, look.lng);
  const uniforms: Record<string, number[]> = {
    size: [size, size], radius: [radius], look: [(look.lat * Math.PI) / 180, (look.lng * Math.PI) / 180],
    sun: [sun.x, sun.y, sun.z], daySize: [day.width(), day.height()], nightSize: [night.width(), night.height()],
  };
  const names = Array.from({ length: effect.getUniformCount() }, (_, i) => effect.getUniformName(i));
  assert.deepEqual([...names].sort(), Object.keys(uniforms).sort());
  const flat = names.flatMap((n) => uniforms[n]);
  assert.equal(flat.length, effect.getUniformFloatCount());
  const surface = kit.MakeSurface(size, size);
  const canvas = surface.getCanvas();
  canvas.clear(kit.Color(7, 12, 24, 1));
  const paint = new kit.Paint();
  paint.setShader(effect.makeShaderWithChildren(flat, [child(day), child(night)]));
  canvas.drawRect(kit.XYWHRect(0, 0, size, size), paint);
  const snap = surface.makeImageSnapshot();
  const pixels = snap.readPixels(0, 0, { width: size, height: size, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Unpremul, colorSpace: kit.ColorSpace.SRGB });
  return {
    png: () => snap.encodeToBytes() as Uint8Array,
    /** the colour where a place is drawn */
    at(lat: number, lng: number): [number, number, number] {
      const p = project(lat, lng, look.lat, look.lng);
      const i = (Math.round(size / 2 - p.y * radius) * size + Math.round(size / 2 + p.x * radius)) * 4;
      return [pixels[i], pixels[i + 1], pixels[i + 2]];
    },
  };
}

test('the picture lines up with the places: desert is sandy, ocean is blue', () => {
  const noon = { lat: 0, lng: 20 };
  const g = draw({ lat: 10, lng: 20 }, noon);
  const [sr, sg, sb] = g.at(23, 10);      // the Sahara
  assert.ok(sr > 140 && sr > sg && sg > sb, `Sahara drew ${sr},${sg},${sb}`);
  const [or, , ob] = g.at(-10, -5);       // the South Atlantic
  assert.ok(ob > or + 15, `Atlantic drew ${or},${ob}`);
});

test('the side away from the sun is dark, with city lights', () => {
  const g = draw({ lat: 30, lng: 31 }, { lat: 0, lng: -149 });   // facing Egypt at midnight
  const desert = g.at(23, 10), cairo = g.at(30.05, 31.25);
  assert.ok(desert[0] < 40, `the Sahara at night drew ${desert}`);
  assert.ok(cairo[0] > desert[0] + 15, `Cairo ${cairo} should glow beside the desert ${desert}`);
});

// GLOBE_PNG=/some/folder npm test: pictures of the globe, to look at
test('pictures', { skip: !process.env.GLOBE_PNG }, async () => {
  const { writeFileSync } = await import('node:fs');
  const out = process.env.GLOBE_PNG!;
  writeFileSync(path.join(out, 'globe-now.png'), draw({ lat: -25, lng: 135 }, sunNow()).png());
  writeFileSync(path.join(out, 'globe-dusk.png'), draw({ lat: 20, lng: 40 }, { lat: -23, lng: 110 }).png());
  writeFileSync(path.join(out, 'globe-near.png'), draw({ lat: -37.8, lng: 145 }, { lat: -23, lng: 145 }, 400, 780).png());
});

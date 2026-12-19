import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glassColor, glassInk, glassWash, rgba, type Rgba } from '../src/ui/glass/material.ts';
import { WATER_PALETTE } from '../src/ui/glass/shaders.ts';
import { moonlight, shore } from '../src/theme/tokens.ts';

/** `top` laid over an opaque colour */
const over = (top: string, under: Rgba): Rgba => {
  const [r, g, b, a] = rgba(top);
  return [r * a + under[0] * (1 - a), g * a + under[1] * (1 - a), b * a + under[2] * (1 - a), 1];
};
const light = ([r, g, b]: Rgba) => [r, g, b].reduce((sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), 0);
const contrast = (a: Rgba, b: Rgba) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
const readable = (ink: string, on: Rgba, what: string) => assert.ok(contrast(over(ink, on), on) >= 4.5, `${what}: ${contrast(over(ink, on), on).toFixed(2)}`);

for (const c of [shore, moonlight]) {
  const ground = rgba(c.ground);

  test(`words on every kind of glass are readable, ${c.scheme}`, () => {
    for (const variant of ['primary', 'clear', 'menu', 'card', 'tinted'] as const) {
      readable(glassInk(variant, c), rgba(glassColor({ variant, c, surface: c.ground })), variant);
    }
    for (const sheen of [c.lg.rail.top, c.lg.rail.mid, c.lg.rail.low]) {
      const rail = over(sheen, over(c.lg.rail.base, ground));
      readable(c.ink, rail, 'an option on the bar');
      readable(c.ink, over(c.lg.selected.fill, rail), 'the chosen tab');
    }
    readable(c.lg.controlInk, rgba(c.lg.control), 'the chosen day');
  });

  // the darkest water, and the brightest: the sunlit or moonlit leak and the lines of light, as strong as they get
  const w = WATER_PALETTE[c.scheme];
  const mix = (a: Rgba, b: Rgba, t: number): Rgba => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t).concat(1) as Rgba;
  const waters = { deep: rgba(w.cTray), paper: rgba(w.cPaper), leak: mix(rgba(w.cPaper), rgba(w.cLeakA), w.leakA), lines: mix(rgba(w.cPaper), rgba(w.cLight), w.causticAmt * 0.5) };

  test(`pop-ups stay readable whatever the water does under them, ${c.scheme}`, () => {
    for (const [name, water] of Object.entries(waters)) {
      const [r, g, b, a] = glassWash('menu', c);
      const pane = mix(water, [r, g, b, 1], a);
      for (const ink of [c.ink, c.ink2, c.ink3]) readable(ink, pane, `pop-up over ${name}, ${ink}`);
      for (const variant of ['clear', 'primary', 'danger'] as const) {
        const [cr, cg, cb, ca] = glassWash(variant, c);
        readable(glassInk(variant, c), mix(water, [cr, cg, cb, 1], ca), `${variant} button over ${name}`);
      }
      const face = [...c.lg.windowFace.matchAll(/rgba\([^)]+\)/g)].map((m) => m[0]);
      for (const f of face) readable(c.ink, over(f, water), `window over ${name}`);
    }
  });

  test(`the main button has no orange in it, ${c.scheme}`, () => {
    const [r, g, b] = rgba(glassColor({ variant: 'primary', c, surface: c.ground }));
    assert.ok(r - b < 0.05, `${r} ${g} ${b}`);
  });
}

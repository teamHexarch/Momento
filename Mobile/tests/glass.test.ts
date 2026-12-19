import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glassColor, glassInk, rgba, type Rgba } from '../src/ui/glass/material.ts';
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
    readable(c.ink, over(c.lg.selected.fill, over(c.lg.bar, ground)), 'the chosen tab');
    readable(c.lg.controlInk, rgba(c.lg.control), 'the chosen day');
  });

  test(`the main button has no orange in it, ${c.scheme}`, () => {
    const [r, g, b] = rgba(glassColor({ variant: 'primary', c, surface: c.ground }));
    assert.ok(r - b < 0.05, `${r} ${g} ${b}`);
  });
}

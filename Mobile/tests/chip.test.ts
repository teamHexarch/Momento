import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moonlight, shore } from '../src/theme/tokens.ts';

// Audit #2, Issue 24: the tile behind a row's icon (Help, Permissions, Logged In On) was a 7% wash, so faint on its
// card it looked like a mistake. It is the page's deeper paper (paper2): it has to stand out from the card, and the
// icon has to stand out from it, by day and by night.
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

for (const c of [shore, moonlight]) {
  test(`${c.scheme}: the icon tile is plainly a tile, and its icon is easy to see`, () => {
    assert.ok(contrast(c.paper2, c.lg.card) >= 1.2, `tile on card ${contrast(c.paper2, c.lg.card).toFixed(2)}`);
    assert.ok(contrast(c.ink, c.paper2) >= 4.5, `icon on tile ${contrast(c.ink, c.paper2).toFixed(2)}`);
    assert.ok(contrast(c.danger, c.paper2) >= 3, `danger icon on tile ${contrast(c.danger, c.paper2).toFixed(2)}`);
  });
}

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gutter } from '../src/theme/tokens.ts';
import { facts } from '../src/ui/facts.ts';
import { GRID, gridTile } from '../src/ui/photoGrid.ts';
import { titleDrop } from '../src/ui/titleDrop.ts';
import { TITLE, titleGrowth } from '../src/ui/titleGrowth.ts';

test('photos and their gaps fill the space between a window’s margins, and never spill over it', () => {
  for (const width of [320, 360, 391.4, 411.4, 480, 640]) for (const columns of [3, 5]) {
    const used = gridTile(width, columns) * columns + GRID.gap * (columns - 1);
    const room = width - gutter * 2;
    assert.ok(used <= room && room - used < 0.06, `${width} wide, ${columns} across: ${used} of ${room}`);
  }
});

test('an album’s name grows with the scrolling, both ways, from its size at rest to its largest', () => {
  assert.equal(titleGrowth(0, 100, 300), 1);
  assert.equal(titleGrowth(-40, 100, 300), 1);
  assert.equal(titleGrowth(TITLE.over, 100, 300), TITLE.grown / TITLE.size);
  assert.equal(titleGrowth(9999, 100, 300), TITLE.grown / TITLE.size);
  assert.ok(Math.abs(titleGrowth(TITLE.over / 2, 100, 300) - (1 + TITLE.grown / TITLE.size) / 2) < 1e-9);
});

test('a long name grows only as far as it fits beside the buttons', () => {
  for (const widest of [280, 299, 300, 310]) assert.ok(titleGrowth(9999, widest, 300) * widest <= Math.max(300, widest) + 1e-9);
  assert.equal(titleGrowth(9999, 310, 300), 1);
  assert.equal(titleGrowth(50, 0, 0), 1);
});

test('short facts never break in half; an address still can', () => {
  assert.equal(facts(['Hosted by you', '', '16 photos', '12 Collins Street, Melbourne']), ['Hosted\u00A0by\u00A0you', '16\u00A0photos', '12 Collins Street, Melbourne'].map((f) => `\u2068${f}\u2069`).join(' · '));
});

test('titles in the title font drop by a tenth of their size; other scripts stay put', () => {
  for (const [size, drop] of [[24, 2.4], [28, 2.8], [32, 3.2]] as const) for (const title of ['Notifications', 'MOM-4821', '3 selected', 'Été 2026']) {
    assert.ok(Math.abs(titleDrop(size, title) - drop) < 1e-9, title);
  }
  for (const title of ['الإشعارات', '通知', 'सूचनाएं', 'Уведомления']) assert.equal(titleDrop(28, title), 0, title);
});

test('a name grown to its largest keeps its capitals at least a margin from the window’s top', () => {
  const CAPS = 0.67, LINE = 32;
  for (const lines of [1, 2]) {
    const middle = gutter + Math.max(44, LINE * lines) / 2;
    const letters = LINE * (lines - 1) + TITLE.size * CAPS;
    assert.ok(middle - (letters * (TITLE.grown / TITLE.size)) / 2 >= gutter, `${lines} lines`);
  }
});

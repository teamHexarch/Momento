import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CAMERAS, fromCamera, SAMPLE } from '../src/home/sample.ts';

test('every sample photo is bundled, once', () => {
  assert.equal(new Set(SAMPLE.map((p) => p.id)).size, SAMPLE.length);
  for (const p of SAMPLE) assert.ok(existsSync(new URL(`../assets/sample/${p.id}.webp`, import.meta.url)), `${p.id}`);
});

test('each camera has photos, and together they are the whole album', () => {
  assert.equal(fromCamera('all').length, SAMPLE.length);
  const each = CAMERAS.map((c) => fromCamera(c.key).length);
  assert.ok(each.every((n) => n > 0));
  assert.equal(each.reduce((a, b) => a + b, 0), SAMPLE.length, 'the count shown on Home is the count in the album');
});

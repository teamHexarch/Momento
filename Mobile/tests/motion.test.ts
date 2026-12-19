import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLOSE, FROM, lift, OPEN, TO, toward } from '../src/ui/motion.ts';

const panel = { x: 10, y: 60, w: 380, h: 700 };
const bell = { x: 330, y: 0, w: 48, h: 48 };
/** a wide, short settings row: what used to squash a closing page flat */
const row = { x: 24, y: 500, w: 360, h: 60 };

test('it drifts from the side of what was tapped, a direction of length 1', () => {
  const up = toward(bell, panel);
  assert.ok(up.x > 0 && up.y < 0, 'the bell is up and to the right');
  assert.ok(Math.abs(Math.hypot(up.x, up.y) - 1) < 1e-9);
  assert.deepEqual(toward(panel, panel), { x: 0, y: 0 });
  assert.deepEqual(toward(null, panel), { x: 0, y: 1 }, 'nothing to point at: from just below');
});

test('width and height always scale together, never past full size, whatever was tapped', () => {
  for (const origin of [bell, row, null]) {
    for (const closing of [false, true]) {
      for (let p = -0.1; p <= 1.1; p += 0.05) {
        const at = lift(p, toward(origin, panel), closing, false);
        assert.ok(at.scale >= (closing ? TO : FROM).scale - 1e-9 && at.scale <= 1, `${p}: ${at.scale}`);
        assert.ok(Math.hypot(at.x, at.y) <= (closing ? TO : FROM).drift + 1e-9);
        assert.ok(at.opacity >= 0 && at.opacity <= 1);
      }
    }
  }
});

test('open, nothing is left over', () => {
  const at = lift(1, toward(bell, panel), false, false);
  assert.ok(at.x === 0 && at.y === 0);
  assert.equal(at.scale, 1);
  assert.equal(at.opacity, 1);
});

test('with less motion it only fades', () => {
  const at = lift(0.5, toward(bell, panel), false, true);
  assert.ok(at.x === 0 && at.y === 0);
  assert.equal(at.scale, 1);
  assert.equal(at.opacity, 0.5);
});

test('closing is quicker than opening', () => {
  assert.ok(CLOSE.ms < OPEN.ms);
});

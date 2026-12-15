import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowed, monthGrid, onDay, sameDay, shiftMonth } from '../src/ui/calendar.ts';

test('a month is six whole weeks, Sunday first, with the neighbours filling in', () => {
  const grid = monthGrid(2026, 11);   // December 2026 starts on a Tuesday
  assert.equal(grid.length, 42);
  assert.equal(grid[0].date.getDay(), 0);
  assert.ok(sameDay(grid[0].date, new Date(2026, 10, 29)));
  assert.equal(grid[0].inMonth, false);
  assert.ok(sameDay(grid[2].date, new Date(2026, 11, 1)));
  assert.equal(grid[2].inMonth, true);
  assert.equal(grid.filter((d) => d.inMonth).length, 31);
});

test('days before the earliest or after the latest can’t be picked; the boundary days can', () => {
  const min = new Date(2026, 11, 15, 18, 30);
  assert.equal(allowed(new Date(2026, 11, 14), min), false);
  assert.equal(allowed(new Date(2026, 11, 15, 1), min), true);
  assert.equal(allowed(new Date(2026, 11, 16), undefined, new Date(2026, 11, 15)), false);
});

test('moving to another day keeps the time; months move from the 1st', () => {
  const moved = onDay(new Date(2026, 0, 31, 9, 45), new Date(2026, 1, 3));
  assert.deepEqual([moved.getMonth(), moved.getDate(), moved.getHours(), moved.getMinutes()], [1, 3, 9, 45]);
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 });
  assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, month: 11 });
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backoff, isRaw, planBatches, retryable, tooBig } from '../src/upload/batches.ts';

const MB = 1048576;

test('batches hold at most 3 photos', () => {
  const files = Array.from({ length: 7 }, () => ({ size: MB }));
  assert.deepEqual(planBatches(files).map((b) => b.length), [3, 3, 1]);
});

test('batches stay under 24 MB, and a big photo goes alone', () => {
  const files = [{ size: 10 * MB }, { size: 10 * MB }, { size: 10 * MB }, { size: 40 * MB }, { size: MB }];
  assert.deepEqual(planBatches(files).map((b) => b.map((f) => f.size / MB)), [[10, 10], [10], [40], [1]]);
});

test('limits from the server config', () => {
  const limits = { maxPhotoMB: 50, maxRawMB: 300 };
  assert.equal(tooBig('a.jpg', 51 * MB, limits), true);
  assert.equal(tooBig('a.CR3', 200 * MB, limits), false);
  assert.equal(isRaw('IMG_1.dng'), true);
});

test('retries', () => {
  assert.equal(retryable(0), true);
  assert.equal(retryable(503), true);
  assert.equal(retryable(409), false);
  assert.equal(backoff(1), 1500);
  assert.equal(backoff(3), 6000);
});

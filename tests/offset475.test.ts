import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hullToImage, readHullLocation } from '../src/coordinate-spaces.ts';
test('project grouped mounts without accepting an unpaired or missing offset', () => {
  const frame = { center: [12, 7], height: 43 },
    positions = readHullLocation([12, 3, 7, -4]);
  assert.deepEqual(hullToImage(frame, positions), [9, 24]);
  assert.deepEqual(hullToImage(frame, positions, 2), [16, 29]);
  for (const index of [1, -2, 4, 0.5, NaN]) {
    assert.throws(() => hullToImage(frame, positions, index), RangeError);
  }
});

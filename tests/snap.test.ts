import test from 'node:test';
import assert from 'node:assert/strict';
import { pairIndex, adjust } from '../src/snap.ts';
test('pair uniqueness, grid and constant display threshold', () => {
  assert.equal(pairIndex([0, 5, 0, -5, 2, 0], 0), 1);
  assert.equal(pairIndex([0, 5, 0, -5, 0, -5.01], 0), -1);
  assert.deepEqual(adjust([2.31, 3.8], '0.5', [], 1), [2.5, 4]);
  const b = [0, 0, 10, 0, 10, 10];
  assert.deepEqual(adjust([5, -2], 'edge', b, 4), [5, 0]);
  assert.deepEqual(adjust([5, -2], 'edge', b, 5), [5, -2]);
});

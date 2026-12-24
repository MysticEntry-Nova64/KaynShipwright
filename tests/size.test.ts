import test from 'node:test';
import assert from 'node:assert/strict';
import { scalePlan } from '../src/size-controls.ts';
test('size uses a percent of current dimensions and preserves the cap', () => {
  assert.deepEqual(scalePlan(240, 360, 125), { factor: 1.25, width: 300, height: 450 });
  assert.equal(scalePlan(300, 450, 100).factor, 1);
  for (const input of [NaN, Infinity, -5, 0, 1001]) {
    assert.ok(scalePlan(300, 450, input).error);
  }
  assert.ok(scalePlan(3000, 4000, 500).error);
});

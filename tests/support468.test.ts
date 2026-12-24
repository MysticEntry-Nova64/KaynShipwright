import test from 'node:test';
import assert from 'node:assert/strict';
import { parentPlan } from '../src/contribution.ts';
const base: any = { defense: { type: 'FRONT', arc: 180 } };
const parts = [
  { key: 1, arcShare: 60, powerShare: 40 },
  { key: 2, arcShare: 30, powerShare: 20 },
];
test('loss is idempotent and restores without changing the saved design', () => {
  for (const a of [[], [1], [2, 1], [1, 1], []]) {
    const p = parentPlan(base, parts, new Set(a));
    assert.equal(p.coverage, a.includes(2) ? 90 : a.includes(1) ? 120 : 180);
    assert.equal(p.remaining, a.includes(2) ? 40 : a.includes(1) ? 60 : 100);
  }
});
test('invalid support and duplicates rejected', () => {
  for (const v of [-1, 0.5, NaN, Infinity, 101]) {
    assert.throws(() => parentPlan(base, [{ key: 3, powerShare: v }]));
  }
  assert.throws(() => parentPlan(base, [...parts, ...parts]));
  assert.throws(() => parentPlan(base, [...parts, { key: 4, arcShare: 90 }]));
  assert.throws(() => parentPlan({} as any, parts));
  assert.equal(parentPlan({} as any, [{ key: 1 }]).remaining, 100);
});

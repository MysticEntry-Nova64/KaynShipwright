import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parentPlan } from '../src/contribution.ts';
const base: any = { defense: { type: 'FRONT', arc: 180 } };
const p = { key: 1, backupKey: 2, arcShare: 60, powerShare: 40, capacityShare: 30, gunShare: 25 };
const q = { key: 2, arcShare: 30, powerShare: 20 };
test('backup responds to losses in either order and is never additive', () => {
  for (const a of [[], [1], [2], [1, 2], [2, 1], [1], []]) {
    const r = parentPlan(base, [p, q], new Set(a));
    assert.deepEqual(
      [r.coverage, r.remaining, r.flux, r.damage],
      a.length === 2 ? [90, 40, 70, 75] : a.includes(2) ? [150, 80, 100, 100] : [180, 100, 100, 100],
    );
  }
});
test('reject missing, self, chain, cycle, fan-out and unsafe totals', () => {
  for (const v of [
    [p],
    [{ ...p, backupKey: 1 }],
    [p, { ...q, backupKey: 3 }, { key: 3 }],
    [p, { ...q, backupKey: 1 }],
    [p, q, { key: 3, backupKey: 2 }],
    [p, { ...q, capacityShare: 70 }],
    [p, { ...q, gunShare: 76 }],
    [p, { ...q, gunShare: 0.1 }],
  ]) {
    assert.throws(() => parentPlan(base, v));
  }
});

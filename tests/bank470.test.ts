import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parentPlan } from '../src/contribution.ts';
const base: any = {
  hull: {
    weaponSlots: ['L', 'R'].map((id) => ({ id, locations: [0, 0], type: 'BALLISTIC', mount: 'TURRET' })),
  },
  variants: { entries: [{ fits: ['L', 'R'].map((slot) => ({ slot, item: 'lightac' })) }] },
};
const l = { key: 1, bank: { slots: ['L'], reserve: 50 } },
  r = { key: 2, bank: { slots: ['R'], reserve: 0 } };
test('independent banks and linked restoration', () => {
  for (const [lost, expected] of [
    [[1], [50, 100]],
    [[2], [100, 0]],
    [
      [1, 2],
      [0, 0],
    ],
    [[], [100, 100]],
  ] as const) {
    assert.deepEqual(
      parentPlan(base, [{ ...l, backupKey: 2 }, r], new Set<number>(lost)).banks.map((b) => b.percent),
      expected,
    );
  }
  assert.equal(parentPlan(base, [l, r], new Set([1, 2])).banks[0].percent, 50);
});
test('unassigned or conflicting and unsafe banks', () => {
  for (const bank of [
    { slots: [], reserve: 1 },
    { slots: ['L'], reserve: 101 },
    { slots: ['L'], reserve: NaN },
    { slots: ['L', 'L'], reserve: 0 },
    { slots: ['R'], reserve: 0 },
    { slots: ['x'], reserve: 0 },
    null,
  ]) {
    assert.throws(() => parentPlan(base, [{ key: 1, bank } as any, r]));
  }
  assert.throws(() =>
    parentPlan({ ...base, variants: { entries: [...base.variants.entries, { fits: [] }] } }, [l, r]),
  );
});

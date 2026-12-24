import test from 'node:test';
import assert from 'node:assert/strict';
import { cargoPlan } from '../src/section-cargo.ts';
import sample from '../assembly-example.json' with { type: 'json' };
import type { Project } from '../src/core.ts';
const base = sample.base as unknown as Project;
const parts = [
  { key: 7, cargo: 100 },
  { key: 2, cargo: 150 },
  { key: 9, cargo: 250 },
];
test('allocation follows keys even when reordered', () => {
  for (const [keys, expected] of [
    [[], 850],
    [[7], 750],
    [[9], 600],
    [[7, 9], 500],
    [[7, 2, 9], 350],
  ] as const) {
    const x = cargoPlan(base, [...parts].reverse(), new Set<number>(keys));
    assert.equal(x.available, expected);
    assert.equal(x.fixed, 350);
  }
});
test('structural sections stay neutral, reject inconsistent plans', () => {
  assert.equal(cargoPlan(base, sample.parts).allocated, 0);
  for (const x of [null, NaN, Infinity, -1, 0.1, 851, '100']) {
    assert.throws(() => cargoPlan(base, [{ key: 1, cargo: x as number }]));
  }
  assert.throws(() => cargoPlan(base, [...parts, parts[0]]));
  assert.throws(() => cargoPlan(base, [...parts, { key: 4, cargo: 351 }]));
});

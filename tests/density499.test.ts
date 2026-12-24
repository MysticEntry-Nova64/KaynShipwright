import test from 'node:test';
import assert from 'node:assert/strict';
import { DensityLayout } from '../src/density.ts';

const viewport = { x: 0, y: 0, w: 800, h: 500 };
const anchor = { x: 200, y: 200, r: 5 };
test('same geometry with a different preferred side uses the current preference', () => {
  const layout = new DensityLayout();
  for (const prior of [0, 1, -1, 3]) {
    const solve = (owner: DensityLayout) =>
      owner.begin(viewport, 'same', [], 1).next(anchor, 40, 12, 0, prior, 8);
    assert.deepEqual(solve(layout), solve(new DensityLayout()));
  }
});

test('appending and removing labels retains valid decisions and propagates vacancies', () => {
  const layout = new DensityLayout();
  const slots: number[] = [];
  let reused = 0;
  for (let step = 0; step < 80; step++) {
    const count = 95 + (step % 3);
    const obstacles = step % 4 ? [{ x: 92, y: 10, w: 121, h: 123 }] : [];
    const solve = (owner: DensityLayout) => {
      const frame = owner.begin(viewport, 'fixed', obstacles, count);
      const results = Array.from({ length: count }, (_, index) =>
        frame.next(
          { x: (index % 12) * 55, y: Math.floor(index / 12) * 40, r: 5 },
          index % 8 ? 38 : 115,
          14,
          0,
          slots[index] ?? -1,
          8,
        ),
      );
      return { results, stats: frame.stats };
    };
    const current = solve(layout);
    assert.deepEqual(current.results, solve(new DensityLayout()).results);
    reused += current.stats.reused;
    current.results.forEach((result, index) => {
      if (result) {
        slots[index] = result.b.slot;
      }
    });
  }
  assert.ok(reused > 3000);
});

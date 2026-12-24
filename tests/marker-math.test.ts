import test from 'node:test';
import assert from 'node:assert/strict';
import { stacks, delta, stepFor, nudge, steps } from '../src/marker-math.ts';
import type { Project } from '../src/core.ts';
test('Overlaps cross cell boundaries, merge chains and separate with zoom', () => {
  assert.deepEqual(
    stacks([
      [0, 0],
      [32, 0],
      [16, 0],
      [50, 0],
    ]),
    [[0, 1, 2]],
  );
  assert.deepEqual(
    stacks([
      [-1, -1],
      [0, 0],
      [99, 99],
      [99, 99],
    ]),
    [
      [0, 1],
      [2, 3],
    ],
  );
  assert.deepEqual(
    stacks([
      [0, 0],
      [17, 0],
    ]),
    [],
  );
  assert.equal(stacks(Array.from({ length: 200 }, () => [1, 1])).flat().length, 200);
});
test('Nudging preserves grouped spacing and companion vertex reflection', () => {
  const p = {
    hull: { weaponSlots: [{ id: 'a', locations: [0, 0, 2, 4] }], bounds: [3, 7, 3, -7, 4, 0] },
  } as Project;
  nudge(p, { kind: 'mount', id: 'a' }, [1, -1], false);
  assert.deepEqual(p.hull.weaponSlots[0].locations, [1, -1, 3, 3]);
  nudge(p, { kind: 'vertex', index: 0 }, [0.25, 1], true);
  assert.deepEqual(p.hull.bounds, [3.25, 8, 3.25, -8, 4, 0]);
  assert.throws(() => nudge(p, { kind: 'collision' }, [1, 1], false));
});
test('Steps, axes, corrupt preferences and repeated tenths', () => {
  for (const a of steps) {
    assert.equal(stepFor(String(a)), a);
  }
  for (const x of [null, '', 'Infinity', 'NaN', '0', '-1']) {
    assert.equal(stepFor(x), 1);
  }
  assert.deepEqual(delta('ArrowRight', 1), [0, -1]);
  assert.deepEqual(delta('ArrowUp', 0.25), [0.25, 0]);
  const p = { hull: { shieldCenter: [0, 0] } } as Project;
  for (let i = 0; i < 100; i++) {
    nudge(p, { kind: 'shield' }, [0.1, 0], false);
  }
  assert.deepEqual(p.hull.shieldCenter, [10, 0]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { DensityLayout } from '../src/density.ts';
import { intersects, type Box } from '../src/label-layout.ts';

const view = { x: 0, y: 0, w: 920, h: 580 };
test('local edits match a fresh solve with the same prior anchors', () => {
  let seed = 275;
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const marks = Array.from({ length: 240 }, (_, i) => ({
    x: (i % 20) * 43 + 25,
    y: Math.floor(i / 20) * 43 + 25,
    r: 6,
  }));
  const cache = new DensityLayout();
  const slots = marks.map(() => -1);
  let reused = 0;
  for (let step = 0; step < 140; step++) {
    const i = Math.floor(rng() * marks.length);
    marks[i] = { x: rng() * 940 - 10, y: rng() * 600 - 10, r: 4 + rng() * 10 };
    if (step % 17 === 0) {
      marks.reverse();
    }
    const obstacles: Box[] = marks.map(({ x, y, r }) => ({ x: x - r, y: y - r, w: 2 * r, h: 2 * r }));
    const solve = (d: DensityLayout) => {
      const f = d.begin(view, 'fixed', obstacles, marks.length);
      const result = marks.map((m, j) =>
        f.next(m, j % 9 === 0 ? 91 : 48, 15, j < 2 ? 3 : 0, slots[j], 8),
      );
      return { result, stats: f.stats };
    };
    const a = solve(cache);
    assert.deepEqual(a.result, solve(new DensityLayout()).result);
    reused += a.stats.reused;
    const boxes: Box[] = [];
    a.result.forEach((v, j) => {
      if (!v) {
        return;
      }
      if (!v.b.blocked) {
        slots[j] = v.b.slot;
      }
      assert.ok(!boxes.some((b) => intersects(b, v.b)));
      boxes.push(v.b);
    });
  }
  assert.ok(reused > 15000);
});
test('newly freed space, priority, impossible density and viewport reset', () => {
  const d = new DensityLayout(),
    a = { x: 150, y: 150, r: 6 };
  const cover = [view];
  const frame = d.begin(view, 'a', cover, 1);
  assert.equal(frame.next(a, 40, 12, 0, -1, 8), undefined);
  const cached = d.begin(view, 'a', cover, 1);
  assert.equal(cached.next(a, 40, 12, 0, -1, 8), undefined);
  assert.equal(cached.stats.reused, 1);
  assert.ok(d.begin(view, 'a', [], 1).next(a, 40, 12, 0, -1, 8));
  assert.ok(d.begin(view, 'a', cover, 1).next(a, 40, 12, 4, -1, 8));
  assert.ok(d.begin(view, 'b', cover, 1).stats.fresh);
  assert.ok(d.begin(view, 'b', [], 2).stats.fresh);
});

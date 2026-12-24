import test from 'node:test';
import assert from 'node:assert/strict';
import { MarkerIndex, PointGrid } from '../src/spatial.ts';
import { stacks } from '../src/marker-math.ts';
import { nearestPoint } from '../src/geometry.ts';
import type { Point } from '../src/core.ts';
function oracle(p: Point[]) {
  const unseen = new Set(p.map((_, i) => i)),
    out: number[][] = [];
  for (const start of unseen) {
    const g = [start];
    unseen.delete(start);
    for (const a of g) {
      for (const b of unseen) {
        if (Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]) <= 16) {
          g.push(b);
          unseen.delete(b);
        }
      }
    }
    if (g.length > 1) {
      out.push(g.sort((a, b) => a - b));
    }
  }
  return out;
}
let seed = 447;
const rand = (n: number) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
test('order, insertion, deletion, identical points and arbitrary local moves match independent breadth first search', () => {
  const index = new MarkerIndex(stacks);
  let p: Point[] = [];
  for (let k = 0; k < 230; k++) {
    if (k % 46 === 0) {
      p = Array.from({ length: 145 }, () => [rand(320) - 160, rand(320) - 160]);
    }
    if (k % 17 === 0) {
      p.splice(rand(p.length), 1);
    }
    if (k % 13 === 0) {
      p.push([20, 20]);
    }
    if (k % 39 === 0) {
      p.reverse();
    }
    for (let n = 0; n < 1 + (k % 8); n++) {
      p[rand(p.length)] = n === 0 ? [20, 20] : [rand(340) - 170, rand(340) - 170];
    }
    assert.deepEqual(index.update(p), oracle(p));
    for (let j = 0; j < 20; j++) {
      const x = rand(500) - 250,
        y = rand(500) - 250;
      assert.equal(
        index.clearAt(p, x, y),
        p.every(([a, b]) => Math.hypot(x - a, y - b) > 19),
      );
    }
  }
  assert.deepEqual(index.update([]), []);
});
test('moving an exact-distance bridge splits and rejoins a chain, preserving untouched components', () => {
  const p: Point[] = [
    [0, 0],
    [16, 0],
    [32, 0],
    [500, 0],
    [500, 0],
  ];
  const index = new MarkerIndex(stacks, 1);
  const old = index.update(p);
  p[1][1] = 0.001;
  assert.deepEqual(index.update(p), [[3, 4]]);
  assert.equal(index.update(p)[0], old[1]);
  p[1][1] = 0;
  assert.deepEqual(index.update(p), [
    [0, 1, 2],
    [3, 4],
  ]);
});
test('negative cells, exact thresholds, large points, updates and duplicate-heavy clusters', () => {
  const grid = new PointGrid();
  grid.set(0, [-20, 0]);
  grid.set(1, [1e20, 1e20]);
  assert.ok(grid.visit(-1, 0, 19, () => true));
  assert.ok(!grid.visit(-0.999, 0, 19, () => true));
  grid.set(0, [100, 100]);
  assert.ok(!grid.visit(-20, 0, 19, () => true));
  assert.ok(grid.visit(1e20, 1e20, 16, () => true));
  assert.equal(stacks(Array.from({ length: 2048 }, () => [1e20, 1e20]))[0].length, 2048);
  assert.throws(() => stacks([], 0));
});
test('segment rejection preserves brute force projection and tie order on rotated outlines', () => {
  for (let k = 0; k < 600; k++) {
    const n = 3 + rand(126),
      p: Point = [rand(500) - 250, rand(500) - 250];
    const b = Array.from({ length: n }, (_, i) => [
      Math.cos(k + (i * 2 * Math.PI) / n) * 100,
      Math.sin(k + (i * 2 * Math.PI) / n) * 78,
    ]);
    if (k % 6 === 0) {
      b[1] = b[0];
    }
    let d = Infinity,
      index = 0;
    b.forEach(([x, y], i) => {
      const [u, v] = b[(i + 1) % n],
        dx = u - x,
        dy = v - y;
      const f = Math.min(1, Math.max(0, ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy)));
      const q = Math.hypot(x + f * dx - p[0], y + f * dy - p[1]);
      if (q < d) {
        d = q;
        index = i * 2 + 2;
      }
    });
    const hit = nearestPoint(b.flat(), p);
    assert.equal(hit.index, index);
    assert.equal(hit.distance, d);
  }
  assert.equal(nearestPoint([-1, -1, 1, -1, 1, 1, -1, 1], [0, 0]).index, 2);
});

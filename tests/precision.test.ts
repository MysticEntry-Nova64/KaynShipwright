import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closestContact, contact, resolveDrag, alignment, projectTrace } from '../src/precision.ts';
import type { Point } from '../src/core.ts';
const t = { x: 10, y: -20, angle: 73 };
const box = [0, 0, 20, 0, 20, 10, 0, 10];
test('axes capture per screen axis, independent of zoom, with a precise cutoff', () => {
  for (const z of [0.25, 1, 2, 8]) {
    assert.deepEqual(resolveDrag([10 + 9 / z, -20 - 9 / z], 'axes', t, [], z, false), {
      ...{ x: 10, y: -20 },
      hit: 'XY',
    });
    const x = 10 + 9.01 / z;
    assert.deepEqual(resolveDrag([x, -20 + 8 / z], 'axes', t, [], z, false), { x, y: -20, hit: 'Y' });
  }
});
test('Alt bypasses all modes and unavailable contours never snap', () => {
  const raw: Point = [9.33, -2.16];
  for (const mode of ['free', '1', '0.5', 'axes', 'edge'] as const) {
    assert.deepEqual(resolveDrag(raw, mode, t, box, 1, true), { x: raw[0], y: raw[1], hit: '' });
  }
  assert.equal(resolveDrag(raw, 'edge', t, [], 1, false).hit, '');
  assert.equal(alignment(t, t, 'edge', []), undefined);
  assert.deepEqual(resolveDrag(raw, '0.5', t, [], 1, false), { x: 9.5, y: -2, hit: 'Grid' });
});
test('edge snap projects to the segment interior and rejects points just outside radius', () => {
  assert.deepEqual(resolveDrag([7, -4.5], 'edge', t, box, 2, false), { x: 7, y: 0, hit: 'Edge' });
  assert.equal(resolveDrag([7, -4.51], 'edge', t, box, 2, false).hit, '');
  assert.deepEqual(alignment({ x: 7, y: -40 }, t, 'edge', box), { x: 7, y: 0 });
});
test('asymmetric artwork pivot, scaled and rotated clockwise, maps into Y-up hull units', () => {
  const points: Point[] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const mapped = projectTrace(
    points,
    { width: 20, height: 30, center: [5, 9] },
    { x: 12, y: 4, scale: 2, angle: 90 },
  );
  assert.deepEqual(mapped.map(Math.round), [54, 14, 54, -26, -6, -26, -6, 14]);
  assert.deepEqual(alignment({ x: 9, y: 11 }, t, 'x', []), { x: 10, y: 11 });
  assert.deepEqual(alignment({ x: 9, y: 11 }, t, 'angle', []), { angle: 73 });
});
test('contact checks overlapping spans, sloped edges, gaps and all four sides', () => {
  for (const a of [0, 1] as const) {
    for (const side of [-1, 1] as const) {
      const outside = box.map((n, j) => (j % 2 === a ? n + side * ((a === 0 ? 20 : 10) + 3) : n));
      const hit = closestContact(outside, box)!;
      assert.equal(hit.axis, a);
      assert.equal(hit.delta, -side * 3);
      const inside = box.map((n, j) => (j % 2 === a ? n + side * ((a === 0 ? 20 : 10) - 2) : n));
      assert.equal(closestContact(inside, box)?.delta, side * 2);
    }
  }
  assert.equal(closestContact([24, 12, 25, 15, 28, 12], box), undefined);
  assert.equal(closestContact([], box), undefined);
  const slope = [0, 0, 10, 0, 0, 10];
  const moving = [10, 4, 12, 4, 12, 6, 10, 6];
  assert.deepEqual(contact(moving, slope, 0, 1), { axis: 0, delta: -4, point: [6, 4] });
});

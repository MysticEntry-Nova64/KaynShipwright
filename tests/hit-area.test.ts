import test from 'node:test';
import assert from 'node:assert/strict';
import { nearest, badgeGap } from '../src/hit-area.ts';
import { MarkerIndex } from '../src/spatial.ts';
import { stacks } from '../src/marker-math.ts';
import type { Point } from '../src/core.ts';
for (const limit of [0, 96]) {
  test('bounded nearest, exclusions, equal gaps and moves ' + limit, () => {
    const idx = new MarkerIndex(stacks, limit);
    const points: Point[] = [
      [0, 0],
      [12, 0],
      [-10, 2],
    ];
    idx.update(points);
    const pick = (x: number, y: number) => nearest(idx, points, x, y, () => true);
    assert.equal(pick(6, 0), -1);
    assert.equal(pick(0, 7), 0);
    assert.equal(pick(0, 7.01), -1);
    assert.equal(pick(6.5, 0), 1);
    assert.equal(
      nearest(idx, points, 6.5, 0, (i) => i !== 1),
      0,
    );
    points[1] = [0, 0];
    idx.update(points);
    assert.equal(pick(0, 0), -1);
    points[0] = [120, 80];
    idx.update(points);
    assert.equal(pick(0, 0), 1);
    assert.equal(pick(120, 80), 0);
  });
}
test('badge has room, stays out of blocked space', () => {
  const idx = new MarkerIndex(stacks);
  const points: Point[] = [
    [0, 0],
    [20, 20],
    [40, 40],
  ];
  idx.update(points);
  assert.deepEqual(
    badgeGap(0, 0, () => true, idx, points),
    [30, 30],
  );
  assert.equal(
    badgeGap(0, 0, () => false, idx, points),
    undefined,
  );
});

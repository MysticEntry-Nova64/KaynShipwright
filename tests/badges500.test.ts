import test from 'node:test';
import assert from 'node:assert/strict';
import { BadgeLayout } from '../src/badge-layout.ts';
import { MarkerIndex } from '../src/spatial.ts';
import { stacks } from '../src/marker-math.ts';
import type { Point } from '../src/core.ts';

test('badge decisions match ordered replay after edits, joins, splits, view changes and priority shifts', () => {
  const layout = new BadgeLayout(),
    index = new MarkerIndex(stacks);
  let reused = 0;
  for (let step = 0; step < 110; step++) {
    const count = step < 15 ? 24 : step < 25 ? 25 : 140;
    const points: Point[] = Array.from({ length: count * 2 }, (_, i) => {
      const j = Math.floor(i / 2);
      return [20 + (j % 14) * 46, 30 + Math.floor(j / 14) * 42];
    });
    if (step % 5) {
      points[1] = [step % 3 ? 65 : 120, 30];
    }
    if (step % 7 === 0) {
      points[15] = [222, 220];
    }
    const groups = index.update(points);
    const view = { x: Math.floor(step / 27) * 10, y: 0, width: 710, height: 490 };
    const solve = (owner: BadgeLayout) => {
      const f = owner.begin(points, index, groups.length, view, step < 55 ? 1 : 1.04);
      const rows = groups.map((ids) => f.next(...points[ids[step % ids.length]]));
      return { rows, stats: f.stats };
    };
    const actual = solve(layout);
    assert.deepEqual(actual.rows, solve(new BadgeLayout()).rows);
    reused += actual.stats.reused;
  }
  assert.ok(reused > 1000);
});
test('a new blocker invalidates an existing offset while a stable frame reuses it', () => {
  const layout = new BadgeLayout(),
    index = new MarkerIndex(stacks);
  function draw(x: number) {
    const points: Point[] = [
      [100, 100],
      [100, 100],
      [x, 74],
    ];
    index.update(points);
    const frame = layout.begin(points, index, 1, { x: 0, y: 0, width: 500, height: 500 }, 1);
    return { offset: frame.next(100, 100), stats: frame.stats };
  }
  const first = draw(400);
  assert.equal(draw(400).stats.reused, 1);
  assert.notDeepEqual(draw(74).offset, first.offset);
  assert.deepEqual(draw(400).offset, first.offset);
});

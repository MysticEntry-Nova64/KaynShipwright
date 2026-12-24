import test from 'node:test';
import assert from 'node:assert/strict';
import { Occupancy, intersects, place, leader } from '../src/label-layout.ts';
test('spatial occupancy agrees with full scan including negative cells and huge labels', () => {
  let seed = 448;
  const next = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % 1800) - 900;
  const state = new Occupancy();
  const boxes = Array.from({ length: 400 }, () => ({
    x: next(),
    y: next(),
    w: 1 + (Math.abs(next()) % 140),
    h: 1 + (Math.abs(next()) % 35),
  }));
  boxes.push({ x: -5000, y: 0, w: 11000, h: 3 });
  for (const b of boxes) {
    state.add(b);
  }
  for (let i = 0; i < 5000; i++) {
    const q = { x: next(), y: next(), w: 1 + (Math.abs(next()) % 100), h: 14 };
    const expect = boxes.some(
      (b) => !(b.x + b.w <= q.x || q.x + q.w <= b.x || b.y + b.h <= q.y || q.y + q.h <= b.y),
    );
    assert.equal(state.blocked(q), expect);
  }
});
test('selected label remains inside all four edges and prior legal position wins', () => {
  const view = { x: -400, y: -200, w: 800, h: 400 };
  for (const x of [-396, 396]) {
    for (const y of [-196, 196]) {
      const a = { x, y, r: 6 },
        o = new Occupancy(),
        blocker = { x: x - 6, y: y - 6, w: 12, h: 12 };
      o.add(blocker);
      const b = place(a, 110, 19, view, o);
      assert.ok(b.x >= -400 && b.y >= -200 && b.x + b.w <= 400 && b.y + b.h <= 200);
      assert.ok(!intersects(b, blocker));
    }
  }
  const a = { x: 0, y: 0, r: 6 };
  assert.equal(place(a, 36, 19, view, new Occupancy(), 3).slot, 3);
});
test('leader terminates at the caption and rejects a blocked route', () => {
  const a = { x: 0, y: 0, r: 5 },
    b = { x: 40, y: -10, w: 100, h: 20 },
    o = new Occupancy();
  assert.deepEqual(leader(a, b, o), [5, 0, 40, 0]);
  o.add({ x: 22, y: -6, w: 12, h: 12 });
  assert.equal(leader(a, b, o), undefined);
});
test('impossible placements are flagged, bounded and deterministic', () => {
  const o = new Occupancy(),
    view = { x: 0, y: 0, w: 80, h: 35 };
  o.add(view);
  const a = { x: 20, y: 12, r: 8 },
    b = place(a, 200, 30, view, o);
  assert.ok(b.blocked);
  assert.deepEqual(b, place(a, 200, 30, view, o));
});

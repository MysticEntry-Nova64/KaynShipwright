import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectSections } from '../src/topology.ts';
const make = (x: number, angle = 0, r = 10, w = 1) =>
  ({
    key: x,
    x,
    y: 0,
    angle,
    project: { hull: { bounds: [5, w, 5, -w, -5, -w, -5, w], collisionRadius: r } },
  }) as any;
test('scan, touch, rotate, containment and detached state', () => {
  const run = (x: number, a = 0) => inspectSections([make(0), make(x, a)], new Set());
  assert.equal(run(6).scans, 1);
  assert.equal(run(6).contacts, 0);
  assert.equal(run(2).contacts, 1);
  assert.equal(run(-6, 90).contacts, 1);
  assert.equal(run(21).scans, 0);
  assert.equal(inspectSections([make(0), make(1)], new Set([1])).scans, 0);
  const b = make(1, 0, 1, 6);
  b.project.hull.bounds = b.project.hull.bounds.map((v: number) => v * 2);
  assert.equal(inspectSections([make(0), b], new Set()).contacts, 1);
  assert.equal(inspectSections([make(0), b], new Set(), 0).unknown, 1);
  b.project.hull.bounds = [];
  assert.equal(inspectSections([make(0), b], new Set()).empty, 1);
});

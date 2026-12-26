import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sectionPath } from '../src/section-path.ts';
import type { Section } from '../src/components.ts';
import type { Slot } from '../src/core.ts';
test('Rotated section projects through parent and sibling and never itself', () => {
  const source = {
    key: 1,
    x: 0,
    y: 20,
    angle: 180,
    project: { hull: { bounds: [-4, -4, 4, -4, 4, 4, -4, 4], collisionRadius: 6 } },
  } as Section;
  const parts = [source, { ...source, key: 0, y: 0 }, { ...source, key: 2, y: -30 }];
  const ray = sectionPath({ locations: [1, 0], angle: 0 } as Slot, parts, new Set(), 60, source);
  assert.deepEqual(ray.crossed, [0, 2]);
  assert.equal(ray.start[1], -19);
  assert.ok(Math.abs(ray.end[0]) < 1e-8);
});

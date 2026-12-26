import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sectionPath } from '../src/section-path.ts';
import type { Section } from '../src/components.ts';
import type { Slot } from '../src/core.ts';
test('Section crossings use rotated outlines, separation, missing and unknown states', () => {
  const part = {
    key: 1,
    x: 8,
    y: 25,
    angle: 90,
    project: { hull: { bounds: [-10, -2, 10, -2, 10, 2, -10, 2], collisionRadius: 12 } },
  } as Section;
  const slot = { locations: [0, 0], angle: 0 } as Slot;
  const ray = (range = 50, lost = new Set<number>()) => sectionPath(slot, [part], lost, range);
  assert.deepEqual(ray().crossed, [1]);
  assert.deepEqual(ray(22).crossed, []);
  assert.deepEqual(ray(50, new Set([1])).crossed, []);
  part.angle = 0;
  assert.deepEqual(ray().crossed, []);
  part.project.hull.bounds = [];
  assert.deepEqual(ray().unknown, [1]);
});

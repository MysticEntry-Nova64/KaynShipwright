import test from 'node:test';
import assert from 'node:assert/strict';
import { firingPlan } from '../src/firing.ts';
import { systemFields } from '../src/systems.ts';
import type { Project } from '../src/core.ts';
import type { Preset } from '../src/loadouts.ts';
const ship = {
  systemId: 'ammofeed',
  statistics: {},
  hull: {
    hullSize: 'DESTROYER',
    weaponSlots: ['A', 'B'].map((id) => ({
      id,
      type: 'BALLISTIC',
      size: 'MEDIUM',
      mount: 'HARDPOINT',
      angle: 0,
      arc: 10,
      locations: [84, 0],
    })),
  },
} as unknown as Project;
const preset = {
  hullMods: ['targetingunit'],
  fits: [
    { slot: 'A', item: 'heavyneedler', group: 0 },
    { slot: 'B', item: 'chaingun', group: 0 },
  ],
} as Preset;
test('Range is per mount, with ITU and full-effect Ammo Feeder', () => {
  const plan = firingPlan(ship, preset, 0, 800, 0);
  assert.equal(plan.mixed, true);
  assert.deepEqual(
    plan.rows.map((r) => [r.range, r.beyond, r.outside, r.boost]),
    [
      [840, false, false, true],
      [540, true, false, true],
    ],
  );
  assert.equal(systemFields(ship)['system id'], 'ammofeed');
  assert.equal(firingPlan(ship, preset, 0, 924, 0).rows[0].beyond, false);
  assert.equal(firingPlan(ship, preset, 0, 800, 180).rows[0].outside, true);
  assert.throws(() => firingPlan(ship, preset, 0, NaN, 0));
  assert.equal(firingPlan(ship, preset, 1, 1, 0).rows.length, 0);
});
import { intersectsPath } from '../src/firing.ts';
test('The aim segment stops at the target, including tangency but excluding objects behind', () => {
  const origin = { bow: 84, left: 0 },
    target = { forward: 800, port: 0 };
  for (const [forward, port, radius, expected] of [
    [260, 0, 50, true],
    [260, 50, 50, true],
    [260, 51, 50, false],
    [900, 0, 50, false],
    [0, 0, 50, false],
    [260, 0, 0, false],
  ] as const) {
    assert.equal(intersectsPath(origin, target, { forward, port, radius }), expected);
  }
});

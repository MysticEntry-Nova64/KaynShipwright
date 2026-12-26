import test from 'node:test';
import assert from 'node:assert/strict';
import { fittedStats, targetingConflict } from '../src/fitted-effects.ts';
test('dedicated core class and conflicts', () => {
  const core = 'dedicated_targeting_core';
  assert.match(targetingConflict({ hullSize: 'DESTROYER' }, core)!, /cruiser/);
  assert.equal(targetingConflict({ hullSize: 'CRUISER' }, core), undefined);
  assert.ok(targetingConflict({ hullSize: 'CAPITAL_SHIP' }, core, ['targetingunit']));
  assert.ok(targetingConflict({}, 'advancedoptics', ['high_scatter_amp']));
  assert.equal(fittedStats(new Set([core]), 2).range, 1.35);
});
test('destroyer bonuses do not persist after removal', () => {
  const mods = new Set([
    'fluxcoil',
    'blast_doors',
    'insulatedengine',
    'unstable_injector',
    'advancedoptics',
  ]);
  const stats = fittedStats(mods, 1);
  assert.equal(stats.capacity, 1200);
  assert.equal(stats.range, 0.85);
  assert.equal(stats.speed, 20);
  assert.equal(stats.beam, 170);
  assert.ok(Math.abs(stats.extraHull - 0.3) < 1e-8);
  mods.clear();
  assert.equal(fittedStats(mods, 1).range, 1);
});
import { firingPlan } from '../src/firing.ts';
import type { Project } from '../src/core.ts';
import type { Preset } from '../src/loadouts.ts';
test('RC10 beam flat bonus and injector penalty stack independently', () => {
  const ship = {
    statistics: {},
    hull: {
      hullSize: 'DESTROYER',
      weaponSlots: [
        {
          id: 'P',
          type: 'ENERGY',
          mount: 'TURRET',
          size: 'SMALL',
          arc: 360,
          angle: 0,
          locations: [0, 0],
        },
      ],
    },
  } as unknown as Project;
  for (const [id, expected] of [
    ['targetingunit', 1400],
    ['unstable_injector', 1020],
  ] as const) {
    const fit = {
      fits: [{ slot: 'P', item: 'lrpdlaser', group: 0 }],
      hullMods: ['advancedoptics', id],
    } as Preset;
    assert.equal(firingPlan(ship, fit, 0, 500, 0).rows[0].range, expected);
  }
});

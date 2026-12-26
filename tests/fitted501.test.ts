import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fittedEffects, fittedStats } from '../src/fitted-effects.ts';
import { modIssue, supportedMods } from '../src/hullmods.ts';
import type { Variants } from '../src/loadouts.ts';
for (const id of fittedEffects.keys()) {
  test('Fitted only: ' + id, () => {
    const plan = { active: 0, entries: [{ hullMods: [id] }] } as Variants;
    assert(supportedMods.some((m) => m.id === id));
    assert.equal(modIssue(plan), undefined);
    assert(modIssue({ ...plan, builtIns: [id] }));
    assert(modIssue({ ...plan, entries: [{ ...plan.entries[0], hullMods: [id, id] }] }));
    const rank = id === 'dedicated_targeting_core' ? 2 : 1;
    assert.notDeepEqual(fittedStats(new Set([id]), rank), fittedStats(new Set(), rank));
  });
}
test('Combined effects retain different units', () => {
  const mods = new Set([
    'targetingunit',
    'armoredweapons',
    'fluxdistributor',
    'fluxbreakers',
    'missleracks',
    'magazines',
  ]);
  assert.deepEqual(fittedStats(mods, 1), {
    range: 1.2,
    speed: 0,
    capacity: 0,
    extraHull: 0,
    beam: 0,
    armor: 1.1,
    dissipation: 60,
    turn: 0.75,
    rangefinder: false,
    missileDamage: 1,
    peak: 1,
    decay: 1,
    upkeep: 1,
    missileSpeed: 1,
    health: 2,
    emp: 0.5,
    vent: 1.25,
    missile: 2,
    magazine: 1.5,
  });
  assert.deepEqual(
    [0, 1, 2, 3].map((rank) => fittedStats(mods, rank).dissipation),
    [30, 60, 90, 150],
  );
});
import { targetingConflict } from '../src/fitted-effects.ts';
test('Stock targeting conflicts are scoped to ITU and retain source data', () => {
  const hull = { builtInMods: ['distributed_fire_control', 'foreign'] };
  assert(targetingConflict(hull, 'targetingunit'));
  assert.equal(targetingConflict(hull, 'fluxdistributor'), undefined);
  assert.equal(targetingConflict({ builtInMods: ['foreign'] }, 'targetingunit'), undefined);
  assert.deepEqual(hull.builtInMods, ['distributed_fire_control', 'foreign']);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shieldReason } from '../src/shield-mods.ts';
import { fittedStats } from '../src/fitted-effects.ts';
import { supportedMods } from '../src/hullmods.ts';
import type { Project } from '../src/core.ts';
test('RC10 modifiers preserve shield and installation boundaries', () => {
  const mod = 'stabilizedshieldemitter';
  const project = { hull: { shieldRadius: 50 }, defense: { type: 'FRONT' } } as Project;
  assert.equal(shieldReason(project, mod), undefined);
  delete project.defense;
  assert.match(shieldReason(project, mod) ?? '', /Requires/);
  const stats = fittedStats(new Set(['turretgyros', 'hardened_subsystems', mod, 'eccm']), 1);
  assert.deepEqual(
    [stats.turn, stats.peak, stats.decay, stats.upkeep, stats.missileSpeed],
    [1.75, 1.5, 0.75, 0.5, 1.25],
  );
  assert.ok(!supportedMods.some((m) => m.id === 'safetyoverrides'));
  assert.ok(supportedMods.some((m) => m.id === 'ballistic_rangefinder'));
});

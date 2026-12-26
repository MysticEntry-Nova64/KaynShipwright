import { ballisticSize } from './rangefinder.ts';
export const fittedEffects = new Map([
  [
    'pointdefenseai',
    'Damage to missiles +50%. Fitted mode improves point defense targeting. Does not convert every small weapon.',
  ],
  [
    'ballistic_rangefinder',
    'Uses the largest pure ballistic slot. Small non-PD ballistics gain up to 100 range, or 200 with a large slot. A large slot also helps medium guns.',
  ],
  ['turretgyros', 'Increases weapon turn rate by 75%. Mount arcs stay fixed.'],
  ['hardened_subsystems', 'Extends peak performance by 50% and reduces combat readiness decay by 25%.'],
  ['stabilizedshieldemitter', 'Halves shield upkeep. Requires an active shield design.'],
  ['eccm', 'Missile speed +25%. Improves guidance. Harpoon range stayed at 2500 in the RC10 trial.'],
  [
    'dedicated_targeting_core',
    'Cruiser and capital ships only. Adds 35% or 50% ballistic and energy range. Excludes other targeting cores.',
  ],
  ['insulatedengine', 'Double engine health, +10% hull, half sensor profile.'],
  ['blast_doors', '+20% hull and 60% fewer crew casualties.'],
  [
    'advancedoptics',
    'Beam range +200 units, beam turning rate −30%. Incompatible with High Scatter Amplifier.',
  ],
  [
    'unstable_injector',
    'Speed +25/20/15/15 by class, ballistic and energy range −15%, fighter refit time +25%.',
  ],
  ['fluxcoil', 'Adds 600/1,200/1,800/3,000 flux capacity by ship class.'],
  [
    'targetingunit',
    'Ballistic and energy range +10/20/40/60% by ship class. Incompatible with targeting cores and Distributed Fire Control.',
  ],
  ['missleracks', 'Doubles missile ammo. No effect on ballistic or energy magazines.'],
  ['fluxdistributor', 'Adds 30/60/90/150 flux dissipation per second by ship class.'],
  ['fluxbreakers', 'Halves EMP damage taken and increases active vent rate by 25%.'],
  ['magazines', 'Adds 50% ballistic and energy ammunition. No missile bonus.'],
  ['armoredweapons', 'Armor +10%, weapon health +100%, turn rate −25%. Reduces recoil.'],
]);
export function targetingConflict(hull: { [key: string]: unknown }, id: string, fitted: string[] = []) {
  if (id === 'ballistic_rangefinder') {
    if (!['DESTROYER', 'CRUISER', 'CAPITAL_SHIP'].includes(String(hull.hullSize))) {
      return 'Requires a destroyer or larger ship.';
    }
    if (!ballisticSize(hull)) {
      return 'Requires a pure ballistic slot. Hybrid slots alone do not qualify.';
    }
  }
  const installed = new Set([...(Array.isArray(hull.builtInMods) ? hull.builtInMods : []), ...fitted]);
  if (id === 'advancedoptics' && installed.has('high_scatter_amp')) {
    return 'Advanced Optics conflicts with High Scatter Amplifier.';
  }
  if (id === 'dedicated_targeting_core') {
    if (hull.hullSize !== 'CRUISER' && hull.hullSize !== 'CAPITAL_SHIP') {
      return 'Dedicated Targeting Core requires a cruiser or capital ship.';
    }
    if (
      ['targetingunit', 'advancedcore', 'distributed_fire_control'].some((mod) => installed.has(mod))
    ) {
      return 'Remove the other targeting unit or Distributed Fire Control.';
    }
  }
  if (id === 'targetingunit' && fitted.includes('dedicated_targeting_core')) {
    return 'Remove Dedicated Targeting Core before fitting Integrated Targeting Unit.';
  }

  if (
    id === 'targetingunit' &&
    Array.isArray(hull.builtInMods) &&
    hull.builtInMods.some((mod) =>
      ['dedicated_targeting_core', 'advancedcore', 'distributed_fire_control'].includes(mod),
    )
  ) {
    return 'Integrated Targeting Unit conflicts with the original targeting core or Distributed Fire Control.';
  }
  return undefined;
}
export function fittedStats(mods: ReadonlySet<string>, sizeIndex: number) {
  return {
    range:
      (mods.has('targetingunit')
        ? [1.1, 1.2, 1.4, 1.6][sizeIndex]
        : mods.has('dedicated_targeting_core')
          ? [1, 1, 1.35, 1.5][sizeIndex]
          : 1) * (mods.has('unstable_injector') ? 0.85 : 1),
    speed: mods.has('unstable_injector') ? [25, 20, 15, 15][sizeIndex] : 0,
    capacity: mods.has('fluxcoil') ? [600, 1200, 1800, 3000][sizeIndex] : 0,
    extraHull: (mods.has('blast_doors') ? 0.2 : 0) + (mods.has('insulatedengine') ? 0.1 : 0),
    beam: mods.has('advancedoptics') ? (mods.has('unstable_injector') ? 170 : 200) : 0,
    dissipation: mods.has('fluxdistributor') ? [30, 60, 90, 150][sizeIndex] : 0,
    armor: mods.has('armoredweapons') ? 1.1 : 1,
    turn: (mods.has('armoredweapons') ? 0.75 : 1) * (mods.has('turretgyros') ? 1.75 : 1),
    rangefinder: mods.has('ballistic_rangefinder'),
    missileDamage: mods.has('pointdefenseai') ? 1.5 : 1,
    peak: mods.has('hardened_subsystems') ? 1.5 : 1,
    decay: mods.has('hardened_subsystems') ? 0.75 : 1,
    upkeep: mods.has('stabilizedshieldemitter') ? 0.5 : 1,
    missileSpeed: mods.has('eccm') ? 1.25 : 1,
    health: mods.has('armoredweapons') ? 2 : 1,
    emp: mods.has('fluxbreakers') ? 0.5 : 1,
    vent: mods.has('fluxbreakers') ? 1.25 : 1,
    missile: mods.has('missleracks') ? 2 : 1,
    magazine: mods.has('magazines') ? 1.5 : 1,
  };
}

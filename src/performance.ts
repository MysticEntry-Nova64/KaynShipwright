import { fittedStats } from './fitted-effects.ts';
import { baseline, rank, templates, classes, profile } from './statistics.ts';
import type { Project } from './core.ts';
import { effectiveShield, unfoldSeconds } from './effective-shield.ts';
import { reviewFits, type Variants } from './loadouts.ts';
import { names } from './hullmods.ts';
import { defenseError } from './defense.ts';

// Negative reference indices use stock base data without variant bonuses.
// Index -1 is the bare template with the current project defense and no shared modifications.
export function performanceFor(shipProject: Project, shipVariants: Variants, referenceIndex: number) {
  let comparisonProject = shipProject;
  const referenceClass = classes[-referenceIndex - 2];
  if (referenceClass) {
    const data = templates[referenceClass],
      stats = data.values;
    comparisonProject = {
      ...comparisonProject,
      statistics: profile(stats),
      hull: { ...comparisonProject.hull, hullSize: referenceClass, shieldRadius: data.radius },
      defense: {
        type: 'FRONT',
        arc: data.arc,
        efficiency: stats['shield efficiency'],
        upkeep: stats['shield upkeep'],
      },
    };
  }
  const baseStats = baseline(comparisonProject);
  const selectedVariant = shipVariants.entries[referenceIndex],
    mods = new Set(
      selectedVariant
        ? [
            ...(shipVariants.builtIns ?? []),
            ...(selectedVariant.hullMods ?? []),
            ...(selectedVariant.permaMods ?? []),
          ]
        : [],
    );
  const bonuses = fittedStats(mods, rank(comparisonProject));
  const aux = mods.has('auxiliarythrusters'),
    turn = +baseStats['max turn rate'] * (aux ? 1.5 : 1);
  const shield = effectiveShield(
    { ...comparisonProject, variants: selectedVariant ? shipVariants : undefined },
    referenceIndex,
  );
  const error =
    defenseError(comparisonProject.defense, comparisonProject.hull.shieldRadius) || shield?.error;
  const open = shield && !error ? unfoldSeconds(comparisonProject.hull.shieldRadius, shield) : undefined;
  const fitted = selectedVariant ? reviewFits(comparisonProject, selectedVariant) : undefined;
  return {
    mass: +baseStats.mass,
    weaponTurn: bonuses.turn,
    peakTime: bonuses.peak,
    crDecay: bonuses.decay,
    missileSpeed: bonuses.missileSpeed,
    missileDamage: bonuses.missileDamage,
    decel: +baseStats.deceleration * (aux ? 1.5 : 1),
    eff: comparisonProject.defense?.efficiency,
    upkeep: comparisonProject.defense
      ? +baseStats['flux dissipation'] * comparisonProject.defense.upkeep * bonuses.upkeep
      : undefined,
    cargo: +baseStats.cargo,
    fuel: +baseStats.fuel,
    burn: +baseStats['max burn'],
    monthly: +baseStats['supplies/mo'],
    deployment: +baseStats['supplies/rec'],
    crew: +baseStats['min crew'],
    budget: referenceClass
      ? templates[referenceClass].values['ordnance points']
      : (shipVariants.budget ??
        Math.max(
          ...shipVariants.entries.map((candidate) => reviewFits(comparisonProject, candidate).op),
        )),
    hp: +baseStats.hitpoints * ((mods.has('reinforcedhull') ? 1.4 : 1) + bonuses.extraHull),
    armor:
      (+baseStats['armor rating'] +
        (mods.has('heavyarmor') ? [150, 300, 400, 500][rank(comparisonProject)] : 0)) *
      bonuses.armor,
    speed: +baseStats['max speed'] + bonuses.speed,
    acceleration: +baseStats.acceleration * (aux ? 2 : 1),
    turn,
    zero: turn + 10,
    turnAccel: +baseStats['turn acceleration'] * (aux ? 2 : 1),
    flux: bonuses.capacity + +baseStats['max flux'] + (selectedVariant?.capacitors ?? 0) * 200,
    dissipation:
      bonuses.dissipation + +baseStats['flux dissipation'] + (selectedVariant?.vents ?? 0) * 10,
    type: error ? 'Check defense' : (shield?.type ?? 'None'),
    arc: error ? undefined : shield?.arc,
    damage: error ? undefined : shield?.damage,
    open,
    used: fitted?.op ?? 0,
    warning:
      error ||
      fitted?.errors[0] ||
      (!Number.isFinite(fitted?.op ?? 0) ? 'Review loadout values.' : undefined),
    mods: names([...mods]),
    enhanced: names(selectedVariant?.sMods),
  };
}
export type Stats = ReturnType<typeof performanceFor>;
export const metrics: [keyof Stats, string, string][] = [
  ['hp', 'Hull integrity', ''],
  ['armor', 'Armor', ''],
  ['flux', 'Flux capacity', ''],
  ['dissipation', 'Dissipation', ' /s'],
  ['speed', 'Speed · no boost', ''],
  ['acceleration', 'Acceleration', ''],
  ['turn', 'Turn · normal', '°/s'],
  ['zero', 'Turn · zero flux', '°/s'],
  ['turnAccel', 'Turn acceleration', '°/s²'],
  ['type', 'Shield', ''],
  ['arc', 'Coverage', '°'],
  ['damage', 'Shield damage taken', '%'],
  ['open', 'Deployment', ' s'],
  ['used', 'OP used', ''],
  ['budget', 'OP budget', ''],
  ['mass', 'Mass', ''],
  ['decel', 'Deceleration', ''],
  ['eff', 'Shield base efficiency', ''],
  ['upkeep', 'Shield upkeep', ' /s'],
  ['weaponTurn', 'Weapon turn rate', '×'],
  ['peakTime', 'Peak duration', '×'],
  ['crDecay', 'Readiness decay', '×'],
  ['missileSpeed', 'Missile speed', '×'],
  ['missileDamage', 'Damage to missiles', '×'],
  ['crew', 'Minimum crew', ''],
  ['cargo', 'Cargo', ''],
  ['fuel', 'Fuel', ''],
  ['burn', 'Maximum burn', ''],
  ['deployment', 'Recovery supplies', ''],
  ['monthly', 'Monthly supplies', ''],
];
export function performanceRows(p: Project, v: Variants, left: number, right: number) {
  const values = [left, right].map((i) => performanceFor(p, v, i));
  const rows = metrics.map(([key, label, unit]) => [
    label,
    ...values.map((s) => {
      const n = s[key];
      return typeof n === 'number' && Number.isFinite(n)
        ? n.toLocaleString('en-US', { maximumFractionDigits: key === 'open' ? 3 : 2 }) + unit
        : typeof n === 'string'
          ? n
          : '—';
    }),
  ]);
  return { rows, values };
}

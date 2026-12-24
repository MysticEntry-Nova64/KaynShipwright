import type { Project } from './core.ts';
import stock from './stock436.json' with { type: 'json' };
import table from '../assembly-table.json' with { type: 'json' };
export const classes = ['FRIGATE', 'DESTROYER', 'CRUISER', 'CAPITAL_SHIP'] as const;
export type Size = (typeof classes)[number];
export const names = ['Frigate', 'Destroyer', 'Cruiser', 'Capital ship'];
export const templates = stock.hulls;
export type Values = typeof templates.CRUISER.values;
export type Key = keyof Values;
// Class, defense and OP already have owners. Only store the remaining base statistics.
export type Profile = Omit<Values, 'shield efficiency' | 'shield upkeep' | 'ordnance points'>;
export const keys = Object.keys(templates.CRUISER.values) as Key[];
export const profileKeys = keys.filter(
  (k): k is keyof Profile => !['shield efficiency', 'shield upkeep', 'ordnance points'].includes(k),
);
export const sizeOf = (p: Project) => (p.statistics ? (p.hull.hullSize as Size) : 'CRUISER');
export const rank = (p: Project) => classes.indexOf(sizeOf(p));
export const limitFor = (p: Project) => [10, 20, 30, 50][rank(p)];
export const costFor = (p: Project, id: string) =>
  (stock.costs as Record<string, number[]>)[id]?.[rank(p)];
export const baseline = (p: Project) => p.statistics ?? table.base;
export function values(p: Project): Values {
  const b = baseline(p);
  return {
    ...Object.fromEntries(profileKeys.map((k) => [k, +b[k]])),
    'ordnance points': p.variants?.budget ?? 0,
    'shield efficiency': p.defense?.efficiency ?? 1,
    'shield upkeep': p.defense?.upkeep ?? 0,
  } as Values;
}
export const whole = new Set<Key>([
  'hitpoints',
  'armor rating',
  'min crew',
  'max crew',
  'ordnance points',
  'cargo',
  'fuel',
  'fleet pts',
  'max burn',
  'base value',
  'peak CR sec',
  'max flux',
  'flux dissipation',
]);
export const positive = new Set<Key>([
  'hitpoints',
  'mass',
  'max flux',
  'flux dissipation',
  'max speed',
  'acceleration',
  'deceleration',
  'max turn rate',
  'turn acceleration',
  'shield efficiency',
  'peak CR sec',
  'max burn',
]);
export function invalid(key: Key, n: number) {
  const min = positive.has(key) ? (whole.has(key) ? 1 : 0.01) : 0;
  const max =
    key === 'ordnance points'
      ? 9999
      : key.startsWith('shield ')
        ? 10
        : ['CR to deploy', 'cr %/day'].includes(key)
          ? 100
          : 10000000;
  if (!Number.isFinite(n) || n < min || n > max || (whole.has(key) && !Number.isInteger(n))) {
    return (
      key +
      ' · Use ' +
      (whole.has(key) ? 'a whole number' : 'a value') +
      ' from ' +
      min +
      ' to ' +
      max +
      '.'
    );
  }

  return undefined;
}
export function statsError(p: Project) {
  const b = p?.statistics;
  if (b === undefined) {
    return;
  }
  if (!p.variants) {
    return 'A configured ship needs a loadout.';
  }
  if (
    !b ||
    typeof b !== 'object' ||
    !classes.includes(p.hull?.hullSize as Size) ||
    Object.keys(b).some((k) => !profileKeys.includes(k as keyof Profile))
  ) {
    return 'Check ship statistics and class.';
  }
  for (const k of profileKeys) {
    const error = invalid(k, b[k]);
    if (error) {
      return error;
    }
  }
  if (b['min crew'] > b['max crew']) {
    return 'Minimum crew exceeds crew capacity.';
  }

  return undefined;
}
export function profile(v: Values) {
  return Object.fromEntries(profileKeys.map((k) => [k, v[k]])) as Profile;
}
export function exportStats(p: Project) {
  if (!p.statistics) {
    return {};
  }
  const error = statsError(p);
  if (error) {
    throw Error(error);
  }
  return { ...p.statistics, designation: names[rank(p)] };
}

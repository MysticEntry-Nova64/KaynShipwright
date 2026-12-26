import { fittedEffects } from './fitted-effects.ts';
import { costFor } from './statistics.ts';
import type { Project } from './core.ts';
import { stockMods } from './stock-mods.ts';
import type { Variants, Preset } from './loadouts.ts';
import { shieldMods } from './shield-mods.ts';
const effects = new Map<string, string>([
  ...shieldMods,
  ...fittedEffects,
  ['heavyarmor', 'Adds armor to the hull.'],
  ['reinforcedhull', 'Increases hull integrity.'],
  ['auxiliarythrusters', 'Improves maneuverability.'],
]);
export const supportedMods = stockMods.filter((m) => effects.has(m.id) && Number.isInteger(m.op));
export const explanation = (id: string) => effects.get(id);
export function names(ids: string[] = []) {
  return (
    ids
      .map((id) => stockMods.find((m) => m.id === id)?.name ?? id)
      .sort()
      .join(', ') || 'None'
  );
}
export function modCost(a: Preset, p?: Project) {
  return (a.hullMods ?? []).reduce(
    (n, id) => n + ((p ? costFor(p, id) : undefined) ?? supportedMods.find((m) => m.id === id)?.op ?? 0),
    0,
  );
}
export function modIssue(v: Variants) {
  for (const a of v.entries) {
    const seen = new Set<string>();
    for (const ids of [v.builtIns, a?.hullMods, a?.permaMods, a?.sMods]) {
      if (ids === undefined) {
        continue;
      }
      if (!Array.isArray(ids) || ids.length > supportedMods.length) {
        return 'Check hull modification lists.';
      }
      for (const id of ids) {
        if (!supportedMods.some((m) => m.id === id)) {
          return 'Unsupported hull modification. Check Loadouts.';
        }
        if (fittedEffects.has(id) && ids !== a.hullMods) {
          return 'Use fitted installation for this hull modification.';
        }
        if (ids === a.sMods && (!shieldMods.has(id) || ids.length > 1)) {
          return 'Use one verified shield S-mod per variant in this Lab.';
        }
        if (shieldMods.has(id) && ids !== a.hullMods && ids !== a.sMods) {
          return 'Use fitted or S-mod for shield modifications.';
        }
        if (seen.has(id)) {
          return a.name + ' · ' + names([id]) + ' is already assigned. Remove the duplicate.';
        }
        seen.add(id);
      }
    }
  }

  return undefined;
}

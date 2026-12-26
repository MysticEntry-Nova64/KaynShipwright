import { stockMods } from './stock-mods.ts';
import type { Project } from './core.ts';
import type { Variants } from './loadouts.ts';
export const shieldMods = new Map([
  ['advancedshieldemitter', 'Doubles turn and unfold rates. S-mod triples them.'],
  ['hardenedshieldemitter', 'Reduces shield damage by 20%. No extra reduction measured for S-mod.'],
  ['extendedshieldemitter', 'Adds 60° of coverage. S-mod adds 120° on the tested cruiser.'],
  [
    'frontemitter',
    'Locks Omni forward. In the 180° trial, coverage reached 360°. S-mod reduced damage by 5%.',
  ],
  ['adaptiveshields', 'Converts Front to Omni with 30% less coverage. S-mod retains the original arc.'],
]);
export const conversions = ['frontemitter', 'adaptiveshields'];
export function shieldReason(p: Project, id: string, others: string[] = []) {
  if (!shieldMods.has(id) && id !== 'stabilizedshieldemitter') {
    return;
  }
  if (
    p.specialDefense ||
    !p.defense ||
    !['FRONT', 'OMNI'].includes(p.defense.type) ||
    !(p.hull.shieldRadius > 0)
  ) {
    return 'Requires a Front or Omni shield. Review Systems & defenses.';
  }
  if (conversions.includes(id) && others.some((x) => x !== id && conversions.includes(x))) {
    return 'Remove the other shield conversion first.';
  }
  if (id === 'frontemitter' && p.defense.type !== 'OMNI') {
    return 'Requires an Omni shield. This shield already faces forward.';
  }
  if (id === 'adaptiveshields' && p.defense.type !== 'FRONT') {
    return 'Requires a Front shield. This shield is already Omni.';
  }

  return undefined;
}
export function shieldIssue(p: Project, v?: Variants) {
  if (!v) {
    return;
  }
  for (const a of v.entries) {
    const ids = [...(a.hullMods ?? []), ...(a.sMods ?? [])];
    for (const id of ids) {
      const reason = shieldReason(p, id, ids);
      if (reason) {
        return (
          a.name +
          ' · ' +
          stockMods.find((x) => x.id === id)?.name +
          ' · ' +
          reason.replace(' Review Systems & defenses.', '')
        );
      }
    }
  }

  return undefined;
}

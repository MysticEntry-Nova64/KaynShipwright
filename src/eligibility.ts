import { equipment } from './equipment.ts';
import { supportedMods } from './hullmods.ts';
import { systems, specials } from './systems.ts';
import { catalog } from './wing-catalog.ts';
export type RecordKind = 'weapon' | 'mod' | 'system' | 'wing';
export type RecordInfo = {
  kind: RecordKind;
  id: string;
  name: string;
  source: string;
  restricted: boolean;
  duplicate: boolean;
  range: number;
};
export function eligibility(row: RecordInfo, available: ReadonlySet<string>) {
  if (row.duplicate) {
    return 'Conflicting ID';
  }
  if (row.restricted) {
    return 'Restricted';
  }
  if (row.source) {
    return 'Mod · inspect only';
  }
  const id = row.id;
  const allowed = {
    weapon: () => Object.hasOwn(equipment, id) && available.has(id),
    mod: () => supportedMods.some((m) => m.id === id),
    wing: () => Object.hasOwn(catalog, id),
    system: () => Object.hasOwn(systems, id) || Object.hasOwn(specials, id),
  };
  return allowed[row.kind]() ? 'Catalog match' : 'Inspect only';
}

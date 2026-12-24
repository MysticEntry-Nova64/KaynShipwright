import type { Project } from './core.ts';
import { catalog } from './wing-catalog.ts';
export type Deck =
  | { capacity: number; wing: string; fitted?: never }
  | { capacity: number; fitted: string[]; wing?: never };
export const known = (id: string) => Object.hasOwn(catalog, id);
export function wingLabel(id: string) {
  if (!id) {
    return 'Empty';
  }
  if (!known(id)) {
    return id + ' · imported';
  }
  const label = id.replace(/_wing$/, '').replaceAll('_', ' ');
  return label[0].toUpperCase() + label.slice(1);
}
export function loadout(p: Project) {
  const fixed: string[] = p.hull.builtInWings ?? [];
  const d = p.flightDeck,
    capacity = d?.capacity ?? fixed.length;
  const fitted =
    d?.fitted ?? (Array(Math.max(0, capacity - fixed.length)).fill(d?.wing ?? '') as string[]);
  return {
    fixed,
    fitted,
    capacity,
    slots: [...fixed, ...fitted],
    op: fitted.reduce((sum, id) => sum + (known(id) ? catalog[id].op : 0), 0),
  };
}
export function assign(p: Project, slots: string[], fixed: number) {
  if (fixed) {
    p.hull.builtInWings = slots.slice(0, fixed);
  } else {
    delete p.hull.builtInWings;
  }
  p.flightDeck = { capacity: slots.length, fitted: slots.slice(fixed) };
}
export function deckError(d: Project['flightDeck'], fixed: unknown = []) {
  if (!Array.isArray(fixed) || fixed.some((id) => typeof id !== 'string' || !id.trim())) {
    return 'Choose a wing for each built-in slot.';
  }
  if (d === undefined) {
    return;
  }
  if (
    !d ||
    !Number.isInteger(d.capacity) ||
    d.capacity < 0 ||
    d.capacity > 6 ||
    fixed.length > d.capacity
  ) {
    return 'Capacity must include all built-in wings, up to 6 slots.';
  }
  if ('fitted' in d) {
    if (
      'wing' in d ||
      !Array.isArray(d.fitted) ||
      d.fitted.length !== d.capacity - fixed.length ||
      d.fitted.some((id) => typeof id !== 'string' || (id !== '' && !known(id)))
    ) {
      return 'Check the number and names of fitted wings.';
    }
  } else if (!['', 'mining_drone_wing', 'borer_wing', 'talon_wing'].includes(d.wing)) {
    return 'Unknown legacy test wing.';
  }

  return undefined;
}
export function flightExport(p: Project) {
  const a = loadout(p);
  if (a.capacity > 6 || a.slots.some((id) => id && !known(id))) {
    throw Error('Standalone export requires stock wings and at most six slots.');
  }
  const wings = a.fitted.slice();
  while (wings.length && !wings.at(-1)) {
    wings.pop();
  }
  return { ...a, wings };
}

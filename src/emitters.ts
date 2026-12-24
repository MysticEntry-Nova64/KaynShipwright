import type { Project, Slot, Point } from './core.ts';
export const flak = 'canister_flak';
export const emitters = (p: Project) => p.hull.weaponSlots.filter((s) => s.type === 'SYSTEM');
export function nextEmitterId(p: Project) {
  let n = 1;
  while (p.hull.weaponSlots.some((s) => s.id === 'SYS_' + n)) {
    n++;
  }
  return 'SYS_' + n;
}
export function makeEmitter(p: Project, at: Point): Slot {
  return {
    id: nextEmitterId(p),
    locations: [...at],
    mount: 'HIDDEN',
    size: 'SMALL',
    type: 'SYSTEM',
    angle: 0,
    arc: 5,
  };
}
// Standalone compatibility policy only. Other stock layouts remain editable.
export function emitterIssue(p: Project) {
  const primary = p.systemId === flak,
    secondary = p.specialDefense?.id === flak;
  if (!primary && !secondary) {
    return;
  }
  if (primary && secondary) {
    return 'Choose Canister Flak in only one slot.';
  }
  const slots = emitters(p);
  if (!slots.length) {
    return 'Add a system emitter first. Use Find → Add system emitter.';
  }
  if (slots.some((s) => s.mount !== 'HIDDEN' || s.size !== 'SMALL' || s.locations.length !== 2)) {
    return 'Canister Flak needs small hidden emitters with one point each in this Lab.';
  }
  const seen = new Set<string>();
  for (const s of slots) {
    const k = s.locations.join(',');
    if (seen.has(k)) {
      return 'Move overlapping system emitters apart before exporting Canister Flak.';
    }
    seen.add(k);
  }

  return undefined;
}

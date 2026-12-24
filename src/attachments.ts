import type { Project, Slot, Point } from './core.ts';
import { emitterIssue, emitters } from './emitters.ts';

// Keep the native slot-to-item map authoritative, including imported IDs.
export const isDish = (p: Project, id: string) => p.hull.builtInWeapons?.[id] === 'lidardish';
export const dishes = (p: Project) => p.hull.weaponSlots.filter((s) => isDish(p, s.id));
export function bind(p: Project, id: string, item: string) {
  const map = (p.hull.builtInWeapons ??= {});
  Object.defineProperty(map, id, { value: item, writable: true, configurable: true, enumerable: true });
}
export function moveBinding(p: Project, id: string, next?: string, copy = false) {
  const map = p.hull.builtInWeapons;
  if (!map || !Object.hasOwn(map, id) || next === id) {
    return;
  }
  if (next) {
    bind(p, next, map[id]);
  }
  if (!copy) {
    delete map[id];
  }
}
export function dishId(p: Project) {
  let n = 1;
  while (
    p.hull.weaponSlots.some((s) => s.id === 'DISH_' + n) ||
    Object.hasOwn(p.hull.builtInWeapons ?? {}, 'DISH_' + n)
  ) {
    n++;
  }
  return 'DISH_' + n;
}
export function addDish(p: Project, at: Point): Slot {
  const id = dishId(p);
  bind(p, id, 'lidardish');
  const slot = {
    id,
    locations: at.slice() as Point,
    type: 'DECORATIVE',
    mount: 'TURRET',
    size: 'SMALL',
    arc: 360,
    angle: 0,
  };
  p.hull.weaponSlots.push(slot);
  return slot;
}
export const trialMounts = (p: Project) =>
  p.hull.weaponSlots.filter(
    (s) =>
      s.type === 'BALLISTIC' &&
      s.size === 'SMALL' &&
      s.mount === 'HARDPOINT' &&
      s.locations.length === 2 &&
      !Object.hasOwn(p.hull.builtInWeapons ?? {}, s.id),
  );
export function attachmentIssue(p: Project) {
  const issue = emitterIssue(p);
  if (issue) {
    return issue;
  }
  const slots = dishes(p);
  if (
    slots.length !== Object.values(p.hull.builtInWeapons ?? {}).filter((x) => x === 'lidardish').length
  ) {
    return 'A dish has lost its attachment. Check the slot IDs.';
  }
  if (
    slots.some(
      (s) =>
        s.type !== 'DECORATIVE' ||
        s.mount !== 'TURRET' ||
        s.size !== 'SMALL' ||
        s.locations.length !== 2 ||
        s.arc !== 360,
    )
  ) {
    return 'Use small decorative turret slots with one point and a 360° arc for each dish.';
  }
  if (new Set(slots.map((s) => s.locations.join(','))).size !== slots.length) {
    return 'Separate overlapping Lidar dishes.';
  }
  if (p.systemId !== 'lidararray') {
    return;
  }
  if (!slots.length) {
    return 'Add a Lidar dish on the canvas. Invictus uses four. Reopen Systems to apply the array.';
  }
  if (p.lidarTrialId && !trialMounts(p).some((s) => s.id === p.lidarTrialId)) {
    return 'The trial fitting changed. Reselect a compatible hardpoint in Systems.';
  }

  return undefined;
}
export function dishSummary(p: Project) {
  const n = dishes(p).length;
  return n + ' Lidar dish' + (n === 1 ? '' : 'es');
}

export function geometrySummary(p: Project) {
  const n = emitters(p).length;
  return (dishes(p).length ? dishSummary(p) + ' · ' : '') + n + ' system emitter' + (n === 1 ? '' : 's');
}

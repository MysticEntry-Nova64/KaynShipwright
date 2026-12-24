import { type Project, type Slot, clone, copyProject } from './core.ts';

// Share only flat JSON slots. A new field containing nested data always
// takes the full-copy path, preserving unknown mod-specific properties.
function unchanged(current: Slot, previous: Slot) {
  if (current.id !== previous.id || !Object.isFrozen(previous) || !Object.isFrozen(previous.locations)) {
    return false;
  }
  const keys = Object.keys(current);
  if (keys.length !== Object.keys(previous).length) {
    return false;
  }
  for (const field of keys) {
    if (field === 'locations') {
      if (!Array.isArray(current.locations) || current.locations.length !== previous.locations.length) {
        return false;
      }
      for (let locationIndex = 0; locationIndex < current.locations.length; locationIndex++) {
        if (current.locations[locationIndex] !== previous.locations[locationIndex]) {
          return false;
        }
      }
    } else if (!Object.hasOwn(previous, field) || current[field] !== previous[field]) {
      return false;
    }
  }
  return true;
}
function snapshot(slot: Slot, previous?: Slot): Slot {
  if (previous && unchanged(slot, previous)) {
    return previous;
  }
  const copy = clone(slot);
  if (
    Array.isArray(copy.locations) &&
    copy.locations.every(Number.isFinite) &&
    Object.keys(copy).every(
      (field) => field === 'locations' || copy[field] === null || typeof copy[field] !== 'object',
    )
  ) {
    Object.freeze(copy.locations);
    Object.freeze(copy);
  }
  return copy;
}
export function archive(project: Project, previous?: Project): Project {
  const slots = project.hull.weaponSlots;
  if (!Array.isArray(slots) || slots.length < 96) {
    return copyProject(project);
  }
  const entry = clone({ ...project, image: '', hull: { ...project.hull, weaponSlots: [] as Slot[] } });
  entry.image = project.image;
  entry.hull.weaponSlots = slots.map((slot, slotIndex) =>
    snapshot(slot, previous?.hull.weaponSlots[slotIndex]),
  );
  return entry;
}
export const HISTORY_LIMIT = 80;

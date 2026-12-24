import type { Project, Point, Slot } from './core.ts';
export const docks = (p: Project) => p.hull.weaponSlots.filter((s) => s.type === 'LAUNCH_BAY');
export function addDock(p: Project, at: Point) {
  let i = 1;
  while (p.hull.weaponSlots.some((s) => s.id === 'BAY_' + i)) {
    i++;
  }
  const s: Slot = {
    id: 'BAY_' + i,
    type: 'LAUNCH_BAY',
    mount: 'HIDDEN',
    size: 'LARGE',
    angle: 0,
    arc: 5,
    locations: [...at],
  };
  p.hull.weaponSlots.push(s);
  p.omittedArrays = p.omittedArrays?.filter((k) => k !== 'weaponSlots');
  return s;
}
export function moveDockPoint(s: Slot, index: number, [x, y]: Point) {
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index * 2 >= s.locations.length ||
    ![x, y].every(Number.isFinite)
  ) {
    throw Error('Choose a valid bay or port.');
  }
  const a = s.locations;
  if (index === 0) {
    for (let k = 2; k < a.length; k += 2) {
      a[k] += x - a[0];
      a[k + 1] += y - a[1];
    }
  }
  a[index * 2] = x;
  a[index * 2 + 1] = y;
}
export function capacity(p: Project) {
  return p.flightDeck?.capacity ?? p.hull.builtInWings?.length ?? 0;
}
export { deckError } from './wings.ts';

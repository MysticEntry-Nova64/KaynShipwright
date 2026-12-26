import type { Hull } from './core.ts';
// Stock RC10 PD hints among the editor's fitted ballistic weapons.
const pointDefense = new Set([
  'devastator',
  'dualflak',
  'flak',
  'heavymg',
  'lightdualmg',
  'lightmg',
  'vulcan',
]);
export function ballisticSize(hull: { [key: string]: unknown }) {
  const slots = (hull.weaponSlots as Hull['weaponSlots'] | undefined) ?? [];
  let size = 0;
  for (const slot of slots) {
    if (slot.type === 'BALLISTIC') {
      size = Math.max(size, ['SMALL', 'MEDIUM', 'LARGE'].indexOf(slot.size) + 1);
    }
  }
  return size;
}
export function rangeBonus(
  size: number,
  id: string,
  weapon: { type: string; size: string },
  base: number,
) {
  if (!size || pointDefense.has(id) || weapon.type !== 'BALLISTIC') {
    return 0;
  }
  const large = size === 3;
  const bonus =
    weapon.size === 'SMALL' ? (large ? 200 : 100) : large && weapon.size === 'MEDIUM' ? 100 : 0;
  return Math.max(0, Math.min(bonus, (large ? 900 : 800) - base));
}

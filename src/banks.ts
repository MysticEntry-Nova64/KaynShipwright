import type { Project } from './core.ts';
import { editable } from './loadouts.ts';

export type Bank = { slots: string[]; reserve: number };
type Controller = { key: number; bank?: Bank; backupKey?: number };
export function candidates(base: Project) {
  const entries = base.variants?.entries;
  if (!entries?.length) {
    return [];
  }
  return editable(base).filter(
    (s) =>
      /^[A-Za-z0-9_-]{1,64}$/.test(s.id) &&
      entries.every((v) => v.fits.some((f) => f.slot === s.id && f.item === 'lightac')),
  );
}
export function resolveBanks(base: Project, parts: readonly Controller[], missing: ReadonlySet<number>) {
  const rows: { slot: string; key: number; backup?: number; reserve: number; percent: number }[] = [];
  if (!parts.some((p) => p.bank !== undefined)) {
    return rows;
  }
  const available = new Set(candidates(base).map((s) => s.id));
  const owners = new Set<string>();
  for (const { bank, key, backupKey } of parts) {
    if (bank === undefined) {
      continue;
    }
    if (
      !bank ||
      !Array.isArray(bank.slots) ||
      !bank.slots.length ||
      !Number.isInteger(bank.reserve) ||
      bank.reserve < 0 ||
      bank.reserve > 100
    ) {
      throw Error('Assign at least one mount and use a whole reserve percentage from 0 to 100.');
    }
    for (const slot of bank.slots) {
      if (!available.has(slot)) {
        throw Error('Check weapon banks. Use a Light Autocannon on the same mount in every loadout.');
      }
      if (owners.has(slot)) {
        throw Error('Mount ' + slot + ' already has a controller.');
      }
      owners.add(slot);
      const percent = !missing.has(key)
        ? 100
        : backupKey !== undefined && missing.has(backupKey)
          ? 0
          : bank.reserve;
      rows.push({ slot, key, backup: backupKey, reserve: bank.reserve, percent });
    }
  }
  return rows;
}

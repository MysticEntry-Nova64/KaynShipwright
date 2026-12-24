import { values } from './statistics.ts';
import type { Project } from './core.ts';
export const resources = ['cargo', 'fuel', 'berths', 'thrust'] as const;
type Resource = (typeof resources)[number];
export type Hold = { key: number } & Partial<Record<Resource, number>>;
function partition(
  resource: Resource,
  base: Project,
  parts: Hold[],
  missing: ReadonlySet<number> = new Set(),
) {
  const stats = values(base);
  const intact =
    resource === 'thrust' ? 100 : resource === 'berths' ? stats['max crew'] : stats[resource];
  if (!Number.isSafeInteger(intact) || intact < 0) {
    throw Error('Check the main hull ' + resource + ' capacity.');
  }
  let allocated = 0,
    lost = 0;
  const ids = new Set<number>();
  for (const p of parts) {
    if (!Number.isSafeInteger(p.key) || p.key < 1 || p.key > 999999 || ids.has(p.key)) {
      throw Error('Each section needs a unique attachment.');
    }
    ids.add(p.key);
    const amount = p[resource] === undefined ? 0 : p[resource];
    if (!Number.isSafeInteger(amount) || amount < 0) {
      throw Error('Use whole ' + resource + ' units from zero.');
    }
    allocated += amount;
    if (missing.has(p.key)) {
      lost += amount;
    }
  }
  if (allocated > intact) {
    throw Error('Assigned ' + resource + ' exceeds the hull by ' + (allocated - intact) + ' units.');
  }
  const reserve = resource === 'berths' ? stats['min crew'] : 0;
  if (allocated && intact - allocated < reserve) {
    throw Error(
      'Keep ' +
        reserve +
        ' berths in the main hull for minimum crew. Assign up to ' +
        (intact - reserve) +
        '.',
    );
  }
  return { intact, allocated, fixed: intact - allocated, lost, available: intact - lost, reserve };
}

export function storagePlan(base: Project, parts: Hold[], missing: ReadonlySet<number> = new Set()) {
  return {
    thrust: partition('thrust', base, parts, missing),
    berths: partition('berths', base, parts, missing),
    cargo: partition('cargo', base, parts, missing),
    fuel: partition('fuel', base, parts, missing),
  };
}
export function cargoPlan(base: Project, parts: Hold[], missing?: ReadonlySet<number>) {
  return storagePlan(base, parts, missing).cargo;
}

export type StoragePreview = {
  available: number;
  load: number;
  tank: number;
  aboard: number;
  berths: number;
  thrust?: number;
};
export function deferredFuel(aboard: number, tank: number) {
  return Math.max(0, Math.ceil(aboard - tank));
}

import type { Project } from './core.ts';
import { resolveBanks, type Bank } from './banks.ts';
export type Contribution = {
  bank?: Bank;
  arcShare?: number;
  powerShare?: number;
  capacityShare?: number;
  gunShare?: number;
  backupKey?: number;
};
export function parentPlan(
  base: Project,
  parts: ReadonlyArray<Contribution & { key: number }>,
  missing: ReadonlySet<number> = new Set(),
) {
  const map = new Map(parts.map((p) => [p.key, p]));
  const used = new Set<number>(),
    active: number[] = [],
    failed: number[] = [];
  let capacity = 0,
    guns = 0,
    lostCapacity = 0,
    lostGuns = 0;
  let arc = 0,
    power = 0,
    lostArc = 0,
    lostPower = 0;
  const slots = new Set<number>();
  for (const p of parts) {
    if (slots.has(p.key)) {
      throw Error('Repeated section key.');
    }
    slots.add(p.key);
    const a = p.arcShare === undefined ? 0 : p.arcShare,
      b = p.powerShare === undefined ? 0 : p.powerShare;
    if (!Number.isInteger(a) || a < 0 || !Number.isInteger(b) || b < 0) {
      throw Error('Use whole non-negative contributions.');
    }
    const c = p.capacityShare === undefined ? 0 : p.capacityShare,
      d = p.gunShare === undefined ? 0 : p.gunShare;
    if (![c, d].every((n) => Number.isInteger(n) && n >= 0)) {
      throw Error('Use whole non-negative shares.');
    }
    if (p.backupKey !== undefined) {
      const spare = map.get(p.backupKey);
      if (!spare || spare === p || spare.backupKey !== undefined || used.has(p.backupKey)) {
        throw Error('Choose a different, unassigned backup without a backup of its own.');
      }
      used.add(p.backupKey);
    }
    arc += a;
    power += b;
    capacity += c;
    guns += d;
    if (missing.has(p.key)) {
      if (p.backupKey !== undefined && !missing.has(p.backupKey)) {
        active.push(p.key);
      } else {
        lostArc += a;
        lostPower += b;
        lostCapacity += c;
        lostGuns += d;
        failed.push(p.key);
      }
    }
  }
  if (arc && base.defense?.type !== 'FRONT') {
    throw Error('Shield links require a front shield on the parent.');
  }
  if (arc && arc > base.defense!.arc - 1) {
    throw Error('Leave at least one degree on the parent shield.');
  }
  if (power > 100) {
    throw Error('Combined dissipation shares exceed 100%.');
  }
  if (capacity > 99 || guns > 99) {
    throw Error('Reserve at least 1% of flux capacity and ballistic damage on the main hull.');
  }
  return {
    banks: resolveBanks(base, parts, missing),
    capacity,
    guns,
    flux: 100 - lostCapacity,
    damage: 100 - lostGuns,
    active,
    failed,
    arc,
    power,
    coverage: (base.defense?.arc ?? 0) - lostArc,
    remaining: 100 - lostPower,
  };
}

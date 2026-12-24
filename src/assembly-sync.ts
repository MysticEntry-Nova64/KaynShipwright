import { variantLabel } from './loadouts.ts';
import { geometrySummary } from './attachments.ts';
import type { Project } from './core.ts';
import { systems, specials } from './systems.ts';
type Snapshot = { base: Project; parts: { project: Project }[] };
export function describe(p: Project) {
  const d = p.specialDefense;
  return [
    p.statistics ? p.hull.hullSize + ' · ' + p.statistics.hitpoints + ' HP' : 'Legacy cruiser',
    variantLabel(p) + geometrySummary(p),
    p.hull.hullName + ' (' + p.hull.hullId + ')',
    (p.systemId ? systems[p.systemId][0] : 'No system') +
      (p.unmappedSystems?.length ? ' · Review ' + p.unmappedSystems.join(', ') : ''),
    d
      ? specials[d.id] +
        (d.id === 'phasecloak'
          ? ' · ' + +(100 * d.cost).toFixed(4) + '% / ' + +(100 * d.upkeep).toFixed(4) + '% per second'
          : '')
      : p.defense?.type || 'No defense',
  ].join(' · ');
}
export function differences(saved: Project, p: Project) {
  const fields: string[] = [];
  if (JSON.stringify(saved.statistics) !== JSON.stringify(p.statistics)) {
    fields.push('ship statistics');
  }
  if (JSON.stringify(saved.variants) !== JSON.stringify(p.variants)) {
    fields.push('loadouts');
  }
  if (saved.lidarTrialId !== p.lidarTrialId) {
    fields.push('trial fitting');
  }
  if (
    saved.systemId !== p.systemId ||
    JSON.stringify(saved.unmappedSystems) !== JSON.stringify(p.unmappedSystems)
  ) {
    fields.push('ship system');
  }
  if (
    JSON.stringify(saved.specialDefense ?? saved.defense) !==
    JSON.stringify(p.specialDefense ?? p.defense)
  ) {
    fields.push('defense');
  }
  if (JSON.stringify(saved.flightDeck) !== JSON.stringify(p.flightDeck)) {
    fields.push('wings');
  }
  if (saved.image !== p.image) {
    fields.push('sprite');
  }
  if (
    JSON.stringify(saved.hull) !== JSON.stringify(p.hull) ||
    JSON.stringify(saved.omittedArrays) !== JSON.stringify(p.omittedArrays)
  ) {
    fields.push('hull data');
  }
  return fields;
}
export function review(d: Snapshot, active: Project, open: Project[]) {
  const result: {
    index: number;
    saved: Project;
    source: Project;
    changes: string[];
    ambiguous: boolean;
  }[] = [];
  for (const [index, saved] of [d.base, ...d.parts.map((p) => p.project)].entries()) {
    const candidates = open.filter((p) => p.hull.hullId === saved.hull.hullId);
    const source = candidates.includes(active)
      ? active
      : (candidates[0] ?? (index === 0 ? active : undefined));
    if (!source) {
      continue;
    }
    const changes = differences(saved, source);
    if (changes.length || candidates.length > 1) {
      result.push({ index, saved, source, changes, ambiguous: candidates.length > 1 });
    }
  }
  return result;
}
export function refreshed<T extends Snapshot>(d: T, index: number, p: Project): T {
  const copy = structuredClone(d);
  if (index === 0) {
    copy.base = structuredClone(p);
  } else {
    copy.parts[index - 1].project = structuredClone(p);
  }
  return copy;
}

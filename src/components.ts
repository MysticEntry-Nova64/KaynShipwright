import { resources, storagePlan, type Hold } from './section-cargo.ts';
import type { Project } from './core.ts';
import { degrees, radians, rotate } from './transforms.ts';
const quarterTurnRad = radians({ angle: -90 });

export const sectionLimit = 256;
export type Section = import('./contribution.ts').Contribution &
  import('./durability.ts').Durability &
  Hold & { x: number; y: number; angle?: number; group?: string; label?: string; project: Project };
export const templates = {
  cargo: 'Cargo compartment',
  fuel: 'Fuel reservoir',
  berths: 'Crew quarters',
  thrust: 'Engine section',
};
export function assign(
  base: Project,
  parts: Section[],
  p: Section,
  kind: keyof typeof templates | 'structure',
) {
  const q = { ...p };
  for (const r of resources) {
    delete q[r];
  }
  const rest = parts.filter((a) => a !== p);
  const plan = storagePlan(base, rest);
  if (kind !== 'structure') {
    const t = plan[kind],
      free = t.fixed - t.reserve;
    if (free <= 0) {
      throw Error('No remaining ' + kind + ' to assign. Reduce another allocation first.');
    }
    q[kind] = Math.min(free, Math.max(1, Math.round((t.intact - t.reserve) / 5)));
  }
  storagePlan(base, [...rest, q]);
  return q;
}
export function organize(
  parts: Section[],
  anchor: Section,
  op: 'mirror' | 'copy' | 'rotate' | 'move',
  dx = 0,
  dy = 0,
) {
  const group = anchor.group;
  if (!group || !parts.includes(anchor)) {
    throw Error('Name a group first.');
  }
  const cohort = parts.filter((p) => p.group === group);
  if (op === 'copy' && parts.length + cohort.length > sectionLimit) {
    throw Error('Group exceeds the lab section limit.');
  }
  let key = Math.max(...parts.map((p) => p.key));
  const copies = cohort.map((p) => {
    const q = { ...p };
    if (op === 'move') {
      q.x += dx;
      q.y += dy;
    }
    if (op === 'mirror') {
      q.x = -p.x;
      q.angle = degrees(-(p.angle ?? 0));
    }
    if (op === 'rotate') {
      const [x, y] = rotate(p.x - anchor.x, p.y - anchor.y, quarterTurnRad);
      q.x = anchor.x + Math.round(x * 1e8) / 1e8;
      q.y = anchor.y + Math.round(y * 1e8) / 1e8;
      q.angle = degrees((p.angle ?? 0) + 90);
    }
    if (op === 'copy') {
      q.key = ++key;
      q.group = 'Copy ' + (Math.max(...parts.map((part) => part.key)) + 1);
      q.x += 20;
      delete q.arcShare;
      delete q.capacityShare;
      delete q.gunShare;
      delete q.bank;
      delete q.backupKey;
      delete q.powerShare;
      for (const r of resources) {
        delete q[r];
      }
      if (parts.some((a) => a.group === q.group)) {
        throw Error('Rename the existing copy group first.');
      }
    }
    if (![q.x, q.y].every((n) => Number.isFinite(n) && Math.abs(n) < 10000) || q.key > 999999) {
      throw Error('Group outside attachment range.');
    }
    return q;
  });
  return op === 'copy'
    ? [...parts, ...copies]
    : parts.map((p) => copies.find((c) => c.key === p.key) ?? p);
}
export function appendSections(existing: Section[], incoming: Section[]) {
  if (!incoming.length || existing.length + incoming.length > sectionLimit) {
    throw Error('Choose sections that fit the assembly limit.');
  }
  const ids = new Set(existing.map((p) => p.key)),
    groups = new Set(existing.map((p) => p.group)),
    names = new Map<string, string>();
  const add = structuredClone(incoming);
  let delta = 0;
  while (add.some((p) => existing.some((q) => q.x === p.x + delta && q.y === p.y))) {
    delta += 10;
  }
  for (const p of add) {
    p.key = 1;
    while (ids.has(p.key)) {
      p.key++;
    }
    ids.add(p.key);
    p.x += delta;
    if (Math.abs(p.x) >= 10000) {
      throw Error('Move the source group closer to the center first.');
    }
    delete p.arcShare;
    delete p.capacityShare;
    delete p.gunShare;
    delete p.bank;
    delete p.backupKey;
    delete p.powerShare;
    for (const k of resources) {
      delete p[k];
    }
    if (p.group) {
      if (!names.has(p.group)) {
        let name = p.group,
          i = 1;
        while (groups.has(name)) {
          name = p.group.slice(0, 22) + ' ' + ++i;
        }
        names.set(p.group, name);
        groups.add(name);
      }
      p.group = names.get(p.group);
    }
  }
  return [...existing, ...add];
}
export function complexity(base: Project, parts: Section[]) {
  const count = parts.length;
  const mounts = [base, ...parts.map((p) => p.project)].reduce(
    (n, p) => n + p.hull.weaponSlots.length,
    0,
  );
  const functional = parts.filter((p) => resources.some((r) => p[r])).length;
  return (
    count +
    ' sections · ' +
    functional +
    ' with resource shares · ' +
    mounts +
    ' layout slots across all hulls (including attachments). ' +
    (count > 64
      ? 'Full repair tested through 64 sections. Larger assemblies need campaign testing. '
      : '') +
    'Groups export as direct attachments. Losing one section does not detach its group.'
  );
}

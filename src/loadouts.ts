import type { Project, Slot } from './core.ts';
import { targetingConflict } from './fitted-effects.ts';
import { equipment } from './equipment.ts';
import { catalog } from './wing-catalog.ts';
import { known, loadout } from './wings.ts';
import { shieldIssue } from './shield-mods.ts';
import { limitFor } from './statistics.ts';
import { modIssue, modCost } from './hullmods.ts';
type Fit = { slot: string; item: string; group: number };
export type Preset = {
  sMods?: string[];
  hullMods?: string[];
  permaMods?: string[];
  wings?: string[];
  name: string;
  vents: number;
  capacitors: number;
  fits: Fit[];
  groups: { mode: 'LINKED' | 'ALTERNATING'; auto: boolean }[];
};
export type Variants = { builtIns?: string[]; budget?: number; active: number; entries: Preset[] };
const families: Record<string, string[]> = {
  BALLISTIC: ['BALLISTIC'],
  ENERGY: ['ENERGY'],
  MISSILE: ['MISSILE'],
  SYNERGY: ['ENERGY', 'MISSILE'],
  COMPOSITE: ['BALLISTIC', 'MISSILE'],
  HYBRID: ['BALLISTIC', 'ENERGY'],
  UNIVERSAL: ['BALLISTIC', 'ENERGY', 'MISSILE'],
};
export function editable(p: Project) {
  return p.hull.weaponSlots.filter(
    (s) =>
      Object.hasOwn(families, s.type) &&
      ['HARDPOINT', 'TURRET'].includes(s.mount) &&
      s.locations.length === 2 &&
      !Object.hasOwn(p.hull.builtInWeapons ?? {}, s.id),
  );
}
export function fits(s: Slot, item: string) {
  const e = equipment[item];
  return (
    Object.hasOwn(equipment, item) &&
    Object.hasOwn(families, s.type) &&
    families[s.type].includes(e.type) &&
    s.size === e.size
  );
}
export function initial(p: Project): Variants {
  return structuredClone(
    p.variants ?? {
      active: 0,
      entries: [
        {
          name: 'Standard',
          vents: 0,
          capacitors: 0,
          fits: p.lidarTrialId ? [{ slot: p.lidarTrialId, item: 'lightac', group: 0 }] : [],
          groups: [
            { mode: 'LINKED', auto: false },
            { mode: 'LINKED', auto: false },
            { mode: 'LINKED', auto: false },
          ],
        },
      ],
    },
  );
}
export function shape(v?: Variants, limit = 30) {
  if (v === undefined) {
    return;
  }
  const error = 'Check the saved loadout format.';
  if (
    !v ||
    !Array.isArray(v.entries) ||
    !v.entries.length ||
    v.entries.length > 6 ||
    !Number.isInteger(v.active) ||
    !v.entries[v.active]
  ) {
    return error;
  }
  if (v.budget !== undefined && (!Number.isInteger(v.budget) || v.budget < 0 || v.budget > 9999)) {
    return 'Set a whole OP budget from 0 to 9999.';
  }
  const mods = modIssue(v);
  if (mods) {
    return mods;
  }
  for (const a of v.entries) {
    if (
      a?.wings !== undefined &&
      (!Array.isArray(a.wings) || a.wings.length > 6 || a.wings.some((x) => typeof x !== 'string'))
    ) {
      return error;
    }
    if (
      typeof a?.name !== 'string' ||
      !a.name.trim() ||
      a.name.length > 36 ||
      ![a.vents, a.capacitors].every((x) => Number.isInteger(x) && x >= 0 && x <= limit)
    ) {
      return error;
    }
    if (
      !Array.isArray(a.groups) ||
      a.groups.length !== 3 ||
      a.groups.some(
        (g) => !g || !['LINKED', 'ALTERNATING'].includes(g.mode) || typeof g.auto !== 'boolean',
      )
    ) {
      return error;
    }
    if (
      !Array.isArray(a.fits) ||
      a.fits.some(
        (f) =>
          !f ||
          typeof f.slot !== 'string' ||
          !f.slot ||
          typeof f.item !== 'string' ||
          !Number.isInteger(f.group) ||
          !a.groups[f.group],
      )
    ) {
      return error;
    }
  }

  return undefined;
}
export function fittedWings(p: Project, a: Preset) {
  return a.wings ?? loadout(p).fitted;
}
function wingList(p: Project, a: Preset) {
  const wings = [...fittedWings(p, a)];
  while (wings.length && !wings.at(-1)) {
    wings.pop();
  }
  return wings;
}
export function reviewFits(p: Project, a: Preset) {
  const slots = editable(p),
    seen = new Set<string>(),
    errors: string[] = [];
  const wings = fittedWings(p, a);
  if (wings.length !== loadout(p).fitted.length || wings.some((x) => x && !known(x))) {
    errors.push('Review wing slots after changing the flight deck.');
  }
  let op =
      modCost(a, p) +
      a.vents +
      a.capacitors +
      wings.reduce((n, id) => n + (known(id) ? catalog[id].op : 0), 0),
    eligible = 0;
  for (const f of a.fits) {
    const s = slots.find((x) => x.id === f.slot);
    if (!s || !fits(s, f.item) || seen.has(f.slot)) {
      errors.push(f.slot + ' · remove or replace this incompatible fitting.');
      continue;
    }
    seen.add(f.slot);
    const e = equipment[f.item];
    op += e.op;
    if (s.mount === 'HARDPOINT' && !e.beam && e.type !== 'MISSILE') {
      eligible++;
    }
  }
  return { op, errors, eligible };
}
export function issue(p: Project, v: Variants) {
  for (const a of v.entries) {
    if (!a.name.trim()) {
      return 'Enter a name for each variant.';
    }
    if (![a.vents, a.capacitors].every((x) => Number.isInteger(x) && x >= 0 && x <= limitFor(p))) {
      return a.name + ' · Vents and capacitors must be whole numbers from 0 to ' + limitFor(p) + '.';
    }
  }
  const bad = shape(v, limitFor(p)) || shieldIssue(p, v);
  if (bad) {
    return bad;
  }
  const names = new Set<string>();
  for (const a of v.entries) {
    const key = a.name.trim().toLowerCase();
    if (names.has(key)) {
      return 'Give each loadout a different name.';
    }
    names.add(key);
    for (const id of a.hullMods ?? []) {
      const conflict = targetingConflict(p.hull, id, [
        ...(a.hullMods ?? []),
        ...(v.builtIns ?? []),
        ...(a.permaMods ?? []),
      ]);
      if (conflict) {
        return conflict;
      }
    }
    const { op, errors } = reviewFits(p, a);
    if (v.budget !== undefined && op > v.budget) {
      return (
        a.name +
        ' exceeds the hull budget by ' +
        (op - v.budget) +
        ' OP (' +
        op +
        ' / ' +
        v.budget +
        ').'
      );
    }
    const error = errors[0];
    if (error) {
      return a.name + ' · ' + error;
    }
  }

  return undefined;
}
export function rebind(p: Project, from: string, to?: string) {
  for (const a of p.variants?.entries ?? []) {
    if (to) {
      for (const f of a.fits) {
        if (f.slot === from) {
          f.slot = to;
        }
      }
    } else {
      a.fits = a.fits.filter((f) => f.slot !== from);
    }
  }
}
export function variantPlan(p: Project) {
  const v = p.variants;
  if (!v) {
    return;
  }
  const problem = issue(p, v);
  if (problem) {
    throw Error(problem);
  }
  const used = new Set(v.entries.flatMap((a) => a.fits.map((f) => f.slot)));
  const entries = [v.entries[v.active], ...v.entries.filter((_, i) => i !== v.active)];
  return {
    builtIns: v.builtIns ?? [],
    slots: editable(p).filter((s) => used.has(s.id)),
    op: v.budget ?? Math.max(...entries.map((a) => reviewFits(p, a).op)),
    variants: entries.map((a) => ({
      hullMods: a.hullMods ?? [],
      permaMods: [...(a.permaMods ?? []), ...(a.sMods ?? [])],
      ...(a.sMods?.length ? { sMods: a.sMods } : {}),
      wings: wingList(p, a),
      displayName: a.name.trim(),
      fluxVents: a.vents,
      fluxCapacitors: a.capacitors,
      weaponGroups: a.groups
        .map((g, i) => ({
          mode: g.mode,
          autofire: g.auto,
          weapons: Object.fromEntries(a.fits.filter((f) => f.group === i).map((f) => [f.slot, f.item])),
        }))
        .filter((g) => Object.keys(g.weapons).length),
    })),
  };
}
export function variantLabel(p: Project) {
  const v = p.variants;
  return v
    ? v.entries[v.active].name +
        ' · ' +
        v.entries.length +
        ' loadout' +
        (v.entries.length === 1 ? '' : 's') +
        ' · '
    : '';
}

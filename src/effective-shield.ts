import type { Project } from './core.ts';
import { shieldIssue, shieldMods } from './shield-mods.ts';
import { names } from './hullmods.ts';

// Cruiser assembly preview. Never write derived values to the source defense.
export function effectiveShield(p: Project, index = p.variants?.active ?? 0) {
  const d = p.defense;
  if (!d) {
    return;
  }
  const v = p.variants,
    a = v?.entries[index];
  const error = a ? shieldIssue(p, { active: 0, entries: [a] }) : undefined;
  const fitted = a?.hullMods ?? [],
    enhanced = a?.sMods ?? [];
  const ids = [...fitted, ...enhanced].filter((x) => shieldMods.has(x));
  const rank = (id: string) => (error ? 0 : enhanced.includes(id) ? 2 : fitted.includes(id) ? 1 : 0);
  const front = rank('frontemitter'),
    omni = rank('adaptiveshields'),
    extra = rank('extendedshieldemitter') * 60;
  const type = front ? 'FRONT' : omni ? 'OMNI' : d.type;
  const raw = (d.arc * (front ? 2 : 1) + extra) * (omni === 1 ? 0.7 : 1);
  const arc = Math.min(360, Math.round(raw * 10) / 10);
  const damage = Math.round((rank('hardenedshieldemitter') ? 80 : 100) * (front === 2 ? 0.95 : 1));
  const speed = 1 + rank('advancedshieldemitter');
  return {
    arc,
    type,
    damage,
    speed,
    error,
    changed: !!ids.length && !error,
    variant: a?.name,
    effects: ids.map((id) => names([id]) + (enhanced.includes(id) ? ' · S-mod' : '')),
  };
}

export function unfoldSeconds(radius: number, shield: { arc: number; type: string; speed: number }) {
  return (radius * Math.PI * shield.arc) / 180 / (shield.type === 'FRONT' ? 200 : 100) / shield.speed;
}

import type { Project } from './core.ts';
import { equipment } from './equipment.ts';
import { fits } from './loadouts.ts';

export function activeFit(p: Project) {
  const v = p.variants;
  return v?.entries[v.active];
}
// Stock RC10 weapon_data.csv. Limit estimates to inspected single-cycle or continuous weapons.
// Omit the combined estimate whenever any fitting lacks a known rate.
const sustained = new Map([
  ['lightac', 80],
  ['taclaser', 60],
  ['pdlaser', 40],
  ['irpulse', 120],
  ['harpoon_single', 0],
]);
export function armament(p: Project, cooling?: number) {
  const preset = activeFit(p);
  const lines: string[] = [];
  if (p.defense) {
    lines.push(p.defense.type + ' shield / ' + p.defense.arc + '\u00b0 / upkeep ' + p.defense.upkeep);
  }
  if (!preset?.fits.length) {
    lines.push('No fitted weapons. Attach a project with a saved loadout to arm this section.');
  } else {
    lines.push(preset.name + ' / ' + preset.fits.length + ' fitted');
    const slots = new Map(p.hull.weaponSlots.map((s) => [s.id, s]));
    for (const f of preset.fits) {
      const slot = slots.get(f.slot);
      const gun = equipment[f.item];
      if (!slot || !gun || !fits(slot, f.item)) {
        lines.push('Review ' + f.slot + ' / incompatible fitting');
        continue;
      }
      const group = preset.groups[f.group];
      lines.push(
        gun.name +
          ' / ' +
          slot.id +
          ' / ' +
          slot.mount.toLowerCase() +
          ' ' +
          slot.arc +
          '\u00b0 / G' +
          (f.group + 1) +
          (group?.auto ? ' auto' : ' manual'),
      );
    }
    const rates = preset.fits.map((f) => sustained.get(f.item));
    if (
      cooling !== undefined &&
      !lines.some((line) => line.startsWith('Review ')) &&
      rates.every((rate) => rate !== undefined)
    ) {
      const total = rates.reduce((a, b) => a + b, 0);
      lines.push(
        'Estimated weapon flux at full fire: ' + total + '/s before modifiers and shield costs.',
      );
      if (total > cooling) {
        lines.push(
          'Above base dissipation by ' +
            (total - cooling) +
            '/s. Try a lighter loadout or raise dissipation.',
        );
      }
    }
    lines.push('Auto requests fire. Range, aim, allies and flux can interrupt it.');
  }
  if (p.defense) {
    lines.push('Shield AI reacts to threats. An idle shield may close even when the section is intact.');
  }
  return lines.join('\n');
}

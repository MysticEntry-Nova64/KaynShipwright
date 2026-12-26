import { leadFor, type Motion } from './lead.ts';
import { ballisticSize, rangeBonus } from './rangefinder.ts';
import type { Project } from './core.ts';
import { equipment } from './equipment.ts';
import { editable, fits, type Preset } from './loadouts.ts';
import { rank } from './statistics.ts';
import { fittedStats } from './fitted-effects.ts';
import ranges from './stock-range.json' with { type: 'json' };

export function firingPlan(
  project: Project,
  preset: Preset,
  group: number,
  distance: number,
  bearing: number,
  velocity?: Motion,
) {
  if (
    !Number.isFinite(distance) ||
    distance < 0 ||
    distance > 50000 ||
    !Number.isFinite(bearing) ||
    Math.abs(bearing) > 180
  ) {
    throw Error('Use 0–50,000 units and −180° to 180°.');
  }
  const angle = (bearing * Math.PI) / 180;
  const forward = distance * Math.cos(angle),
    port = distance * Math.sin(angle);
  const slots = new Map(editable(project).map((slot) => [slot.id, slot]));
  const stats = fittedStats(
    new Set([
      ...(preset.hullMods ?? []),
      ...(preset.permaMods ?? []),
      ...(project.variants?.builtIns ?? []),
    ]),
    rank(project),
  );
  const largest = stats.rangefinder ? ballisticSize(project.hull) : 0;
  const rows = preset.fits
    .filter((fit) => group === -1 || fit.group === group)
    .map((fit) => {
      const slot = slots.get(fit.slot);
      if (!slot || !fits(slot, fit.item) || !Object.hasOwn(ranges, fit.item)) {
        return { id: fit.slot, problem: 'Check fitting or missing mount.' } as const;
      }
      const weapon = equipment[fit.item];
      const base = (ranges as Record<string, number>)[fit.item];
      const bonus = rangeBonus(largest, fit.item, weapon, base);
      const range =
        (base + bonus) * (weapon.type === 'MISSILE' ? 1 : stats.range) + (weapon.beam ? stats.beam : 0);
      const [bow, left] = slot.locations;
      const gap = Math.hypot(forward - bow, port - left);
      const offset = (Math.atan2(port - left, forward - bow) * 180) / Math.PI - slot.angle;
      const outside = Math.abs((((offset % 360) + 540) % 360) - 180) > slot.arc / 2 + 1e-6;
      const beyond = gap > range + 1e-6;
      return {
        id: fit.slot,
        bow,
        left,
        name: weapon.name,
        lead: velocity
          ? leadFor(
              fit.item,
              { forward: forward - bow, port: port - left },
              velocity,
              range,
              slot.angle,
              slot.arc,
              slot.mount,
              stats.turn,
            )
          : undefined,
        base,
        bonus,
        range,
        gap,
        arc: slot.arc,
        angle: slot.angle,
        outside,
        beyond,
        boost: project.systemId === 'ammofeed' && weapon.type === 'BALLISTIC',
        problem: null,
      };
    });
  return {
    rows,
    forward,
    port,
    mixed: new Set(rows.flatMap((row) => (row.problem ? [] : [row.range]))).size > 1,
  };
}

export type Obstacle = { forward: number; port: number; radius: number };
export function intersectsPath(
  origin: { bow: number; left: number },
  target: { forward: number; port: number },
  obstacle: Obstacle,
) {
  const deltaForward = target.forward - origin.bow,
    deltaPort = target.port - origin.left;
  const lengthSquared = deltaForward ** 2 + deltaPort ** 2;
  if (lengthSquared === 0 || !(obstacle.radius > 0)) {
    return false;
  }
  const forward = obstacle.forward - origin.bow,
    port = obstacle.port - origin.left;
  const fraction = Math.min(1, Math.max(0, (forward * deltaForward + port * deltaPort) / lengthSquared));
  return (
    (forward - fraction * deltaForward) ** 2 + (port - fraction * deltaPort) ** 2 <= obstacle.radius ** 2
  );
}

import { rotate, radians } from './transforms.ts';
import type { Point, Slot } from './core.ts';
import type { Section } from './components.ts';
import { shape, inside, touches } from './topology.ts';
export function sectionPath(
  slot: Slot,
  parts: Section[],
  missing: ReadonlySet<number>,
  distance: number,
  source?: Section,
) {
  const [x, y] = rotate(-slot.locations[1], -slot.locations[0], radians(source ?? {}));
  const start: Point = [x + (source?.x ?? 0), y - (source?.y ?? 0)];
  const angle = ((slot.angle - (source?.angle ?? 0)) * Math.PI) / 180;
  const end: Point = [start[0] - distance * Math.sin(angle), start[1] - distance * Math.cos(angle)];
  const crossed: number[] = [],
    unknown: number[] = [];
  for (const part of parts) {
    if (part.key === source?.key || missing.has(part.key)) {
      continue;
    }
    const { outline } = shape(part);
    if (outline.length < 3) {
      unknown.push(part.key);
      continue;
    }
    if (
      inside(start, outline) ||
      outline.some((point, index) => touches(start, end, point, outline[(index + 1) % outline.length]))
    ) {
      crossed.push(part.key);
    }
  }
  return { start, end, crossed, unknown };
}

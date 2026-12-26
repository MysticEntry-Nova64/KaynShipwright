import type { Section } from './components.ts';
export function previewDebris(
  parts: Section[],
  missing: ReadonlySet<number>,
  right: number,
  forward: number,
  rotation: number,
) {
  return parts.map((part) =>
    missing.has(part.key)
      ? { ...part, x: part.x + right, y: part.y + forward, angle: (part.angle ?? 0) + rotation }
      : part,
  );
}

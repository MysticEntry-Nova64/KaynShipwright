import { nearestPoint } from './geometry.ts';
import type { Point } from './core.ts';
export function pairIndex(b: number[], i: number) {
  const f = b[i * 2],
    l = b[i * 2 + 1];
  let found = -1;
  if (Math.abs(l) < 0.001) {
    return -1;
  }
  for (let j = 0; j < b.length; j += 2) {
    if (j === i * 2 || Math.hypot(b[j] - f, b[j + 1] + l) > 0.05) {
      continue;
    }
    if (found !== -1) {
      return -1;
    }
    found = j / 2;
  }
  return found;
}
export function adjust(v: Point, mode: string, edges: number[], scale: number): Point {
  if (mode === 'edge') {
    const hit = nearestPoint(edges, v);
    if (hit.distance * scale <= 9) {
      return hit.nearest;
    }
  }
  if (mode === '1' || mode === '0.5') {
    const step = Number(mode);
    return v.map((n) => Math.round(n / step) * step) as Point;
  }
  return v;
}

import type { Point } from './core.ts';
import { nearestPoint } from './geometry.ts';
import { adjust } from './snap.ts';
import { radians, rotate, type Pose, type Frame } from './transforms.ts';

export type Mode = 'touch' | 'free' | 'axes' | 'edge' | '1' | '0.5';
export type Match = 'x' | 'y' | 'both' | 'angle' | 'edge';
export const radius = 9;
// Normalized image points become hull-space coordinates with Y up.
export function projectTrace(points: Point[], frame: Frame, pose: Pose) {
  const k = pose.scale ?? 1;
  return points.flatMap(([u, v]) => {
    const [x, y] = rotate(
      (u * frame.width - frame.center[0]) * k,
      (v * frame.height - (frame.height - frame.center[1])) * k,
      radians(pose),
    );
    return [pose.x + x, pose.y - y];
  });
}
export function resolveDrag(
  raw: Point,
  mode: Mode,
  target: Pose,
  edges: number[],
  zoom: number,
  bypass: boolean,
) {
  let [x, y] = raw,
    hit = '';
  if (!bypass && zoom > 0 && Number.isFinite(zoom)) {
    if (mode === 'axes') {
      if (Math.abs(x - target.x) * zoom <= radius) {
        x = target.x;
        hit = 'X';
      }
      if (Math.abs(y - target.y) * zoom <= radius) {
        y = target.y;
        hit += 'Y';
      }
    } else if (mode === 'edge' && edges.length >= 6) {
      const nearest = nearestPoint(edges, raw);
      if (nearest.distance * zoom <= radius) {
        [x, y] = nearest.nearest;
        hit = 'Edge';
      }
    } else if (mode === '1' || mode === '0.5') {
      [x, y] = adjust(raw, mode, [], zoom);
      hit = 'Grid';
    }
  }
  return { x, y, hit };
}
export function alignment(p: Pose, t: Pose, action: Match, edges: number[]) {
  if (action === 'angle') {
    return { angle: t.angle ?? 0 };
  }
  if (action === 'edge') {
    if (edges.length < 6) {
      return;
    }
    const [x, y] = nearestPoint(edges, [p.x, p.y]).nearest;
    return { x, y };
  }
  return { x: action === 'y' ? p.x : t.x, y: action === 'x' ? p.y : t.y };
}
// For horizontal contact, take the furthest separation needed across all
// shared scan lines. Between vertices each segment difference is linear,
// so checking both ends of each overlapping interval is sufficient.
export function contact(mobile: number[], fixed: number[], axis: 0 | 1, side: 1 | -1) {
  let shift = -Infinity,
    at = 0,
    cross = 0;
  const other = 1 - axis;
  for (let i = 0; i < mobile.length; i += 2) {
    const next = (i + 2) % mobile.length,
      a = mobile[i + other],
      b = mobile[next + other];
    for (let j = 0; j < fixed.length; j += 2) {
      const after = (j + 2) % fixed.length,
        c = fixed[j + other],
        d = fixed[after + other];
      const low = Math.max(Math.min(a, b), Math.min(c, d)),
        high = Math.min(Math.max(a, b), Math.max(c, d));
      if (high < low) {
        continue;
      }
      for (const v of [low, high]) {
        const f0 = fixed[j + axis] * side,
          f1 = fixed[after + axis] * side;
        const m0 = mobile[i + axis] * side,
          m1 = mobile[next + axis] * side;
        const f = c === d ? Math.max(f0, f1) : f0 + ((v - c) * (f1 - f0)) / (d - c);
        const m = a === b ? Math.min(m0, m1) : m0 + ((v - a) * (m1 - m0)) / (b - a);
        if (f - m > shift) {
          shift = f - m;
          at = f * side;
          cross = v;
        }
      }
    }
  }
  if (!Number.isFinite(shift)) {
    return;
  }
  return { axis, delta: shift * side, point: axis === 0 ? [at, cross] : [cross, at] };
}
export function closestContact(mobile: number[], fixed: number[]) {
  if (mobile.length < 6 || fixed.length < 6) {
    return;
  }
  let best: ReturnType<typeof contact>;
  for (const axis of [0, 1] as const) {
    for (const side of [-1, 1] as const) {
      const candidate = contact(mobile, fixed, axis, side);
      if (candidate && (!best || Math.abs(candidate.delta) < Math.abs(best.delta))) {
        best = candidate;
      }
    }
  }
  return best;
}

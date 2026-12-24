import { nudge, type Pick } from './marker-math.ts';
import type { Point, Project } from './core.ts';

export function keyOf(p: Pick) {
  return p.kind + ':' + ('id' in p ? p.id : 'index' in p ? p.index : '');
}
export function movable(p: Pick) {
  return p.kind === 'mount' || p.kind === 'engine' || p.kind === 'vertex';
}
export function combine(current: Pick[], add: Pick[], toggle = false) {
  const result = new Map(current.map((p) => [keyOf(p), p]));
  for (const [key, p] of new Map(add.map((candidate) => [keyOf(candidate), candidate]))) {
    if (!movable(p)) {
      continue;
    }
    if (toggle && result.has(key)) {
      result.delete(key);
    } else {
      result.set(key, p);
    }
  }
  return [...result.values()];
}
// The caller edits one private candidate and validates the whole result.
// Explicit selection wins over automatic pairing. Never translate a linked slot twice.
export function translateGroup(p: Project, picks: Pick[], delta: Point) {
  const unique = combine([], picks);
  if (!unique.length || picks.some((s) => s.kind !== unique[0].kind) || !delta.every(Number.isFinite)) {
    throw Error('Select positions in one active tool.');
  }
  for (const pick of unique) {
    nudge(p, pick, delta, false);
  }
}

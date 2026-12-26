import type { Point } from './core.ts';
import type { Section } from './components.ts';
import { rotate, radians } from './transforms.ts';
import { PointGrid } from './spatial.ts';

function side(a: Point, b: Point, p: Point) {
  const n = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  return Math.abs(n) < 1e-8 ? 0 : Math.sign(n);
}
export function touches(a: Point, b: Point, c: Point, d: Point) {
  for (const i of [0, 1] as const) {
    if (
      Math.max(Math.min(a[i], b[i]), Math.min(c[i], d[i])) >
      Math.min(Math.max(a[i], b[i]), Math.max(c[i], d[i])) + 1e-8
    ) {
      return false;
    }
  }
  return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
}
export function inside([x, y]: Point, poly: Point[]) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i],
      [c, d] = poly[j];
    if (b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b)) {
      hit = !hit;
    }
  }
  return hit;
}
export function shape(p: Section) {
  const h = p.project.hull,
    outline: Point[] = [],
    angle = radians(p);
  let range = h.collisionRadius;
  for (let i = 0; i < h.bounds.length; i += 2) {
    const [u, v] = rotate(-h.bounds[i + 1], -h.bounds[i], angle);
    range = Math.max(range, Math.hypot(u, v));
    outline.push([p.x + u, -p.y + v]);
  }
  return { key: p.key, x: p.x, y: -p.y, r: h.collisionRadius, range, outline };
}
// Design units keep borderline cases independent of zoom. No parent comparisons.
export function inspectSections(parts: Section[], missing: Set<number>, initialBudget = 250000) {
  let budget = initialBudget;
  const grid = new PointGrid(),
    items = parts.filter((p) => !missing.has(p.key)).map(shape);
  const keys = new Set<number>();
  let max = 0,
    scans = 0,
    contacts = 0,
    unknown = 0;
  items.forEach(({ x, y, range }, i) => {
    grid.set(i, [x, y]);
    max = Math.max(max, range);
  });
  items.forEach((a, i) =>
    grid.visit(a.x, a.y, a.range + max, (j) => {
      if (j <= i) {
        return false;
      }
      const b = items[j],
        distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > a.range + b.range) {
        return false;
      }
      if (distance <= a.r + b.r) {
        scans++;
      }
      const u = a.outline,
        v = b.outline,
        cost = u.length * v.length;
      if (!cost || cost > budget) {
        unknown++;
        return false;
      }
      budget -= cost;
      if (
        inside(u[0], v) ||
        inside(v[0], u) ||
        u.some((p, k) => v.some((q, l) => touches(p, u[(k + 1) % u.length], q, v[(l + 1) % v.length])))
      ) {
        contacts++;
        keys.add(a.key);
        keys.add(b.key);
      }
      return false;
    }),
  );
  return {
    items,
    scans,
    contacts,
    unknown,
    keys: [...keys],
    empty: items.filter((i) => !i.outline.length).length,
  };
}

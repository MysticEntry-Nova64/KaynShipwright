import type { Point } from './core.ts';
import type { MarkerIndex } from './spatial.ts';

// Distances are CSS pixels. A tie keeps the actual painted target, or blank space.
export function nearest(
  index: MarkerIndex,
  points: Point[],
  x: number,
  y: number,
  allow: (i: number) => boolean,
  radius = 7,
) {
  let best = Infinity,
    winner = -1;
  index.visit(points, x, y, radius, (i) => {
    const distance = Math.hypot(x - points[i][0], y - points[i][1]);
    if (distance > best + 0.01 || !allow(i)) {
      return false;
    }
    if (distance < best - 0.01) {
      best = distance;
      winner = i;
    } else {
      winner = -1;
    }
    return false;
  });
  return winner;
}

// Prefer space for the whole badge. In dense scenes protect marker centers first.
export function badgeGap(
  x: number,
  y: number,
  available: (u: number, v: number) => boolean,
  index: MarkerIndex,
  points: Point[],
) {
  // Midpoints between nearby diagonal neighbors expose actual gaps at any zoom.
  let result: Point | undefined,
    budget = 160;
  index.visit(points, x, y, 60, (i) => {
    const [u, v] = points[i];
    return index.visit(points, u, v, 38, (j) => {
      if (--budget <= 0) {
        return true;
      }
      if (j <= i) {
        return false;
      }
      const a = (u + points[j][0]) / 2,
        b = (v + points[j][1]) / 2;
      const distance = Math.hypot(a - x, b - y);
      if (
        distance < 26 ||
        distance > 56 ||
        !available(a, b) ||
        index.visit(points, a, b, 13.3, () => true)
      ) {
        return false;
      }
      result = [a - x, b - y];
      return true;
    });
  });
  return result;
}

type Hit = { node: Element; pick: { kind: string } };
const hits = new WeakMap<Event, Element>();
export const inputTarget = (e: Event) => hits.get(e) ?? (e.target as Element);
export function prepareHit(
  svg: SVGSVGElement,
  e: MouseEvent,
  index: MarkerIndex,
  points: Point[],
  marks: Hit[],
  scale: number,
) {
  const node = e.target as Element;
  if (
    !svg.contains(node) ||
    e.shiftKey ||
    e.altKey ||
    e.metaKey ||
    node.closest('[data-stack],[data-handle]')
  ) {
    return;
  }
  const direct = node.closest('[data-slot],[data-geometry]');
  if (direct && !direct.hasAttribute('data-slot')) {
    return;
  }
  const m = svg.getScreenCTM();
  if (!m || Math.abs(m.a - scale) > 0.001 || m.b || m.c) {
    return;
  }
  const x = e.clientX - m.e,
    y = e.clientY - m.f;
  let painted: Element[] | undefined;
  const i = nearest(index, points, x, y, (j) => {
    const { node: marker, pick } = marks[j];
    if (!marker.isConnected || pick.kind === 'radius' || pick.kind === 'collision') {
      return false;
    }
    if (!direct || marker === direct) {
      return true;
    }
    // Only another painted weapon can outrank a direct hit.
    if (pick.kind !== 'mount') {
      return false;
    }
    painted ??= svg.ownerDocument.elementsFromPoint(e.clientX, e.clientY);
    return painted.some((el) => el.closest('[data-slot]') === marker);
  });
  if (i >= 0) {
    hits.set(e, marks[i].node);
  }
}

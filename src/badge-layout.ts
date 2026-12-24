import type { Point } from './core.ts';
import { MarkerIndex, PointGrid } from './spatial.ts';
import { badgeGap } from './hit-area.ts';

const candidates = [
  [-26, -26],
  [26, -26],
  [-26, 26],
  [26, 26],
  [-38, 0],
  [38, 0],
  [0, -38],
  [0, 38],
  [-38, -38],
  [38, -38],
  [-38, 38],
  [38, 38],
  [-54, 0],
  [54, 0],
  [0, -54],
  [0, 54],
] as const;

type Offset = readonly [number, number];
type Decision = { x: number; y: number; offset: Offset; adaptive: boolean };
type View = { x: number; y: number; width: number; height: number };

// Only screen positions survive a draw. Identity and event targets always come
// from the current group. Changed earlier badge centers invalidate later choices.
export class BadgeLayout {
  private previous: Decision[] = [];
  private points: Point[] = [];
  private view = '';

  begin(points: Point[], neighbors: MarkerIndex, count: number, box: View, scale: number) {
    const indexed = count > 24;
    let grid: PointGrid | undefined;
    const key = [box.x, box.y, box.width, box.height, scale, indexed].join('|');
    const reuse = this.view === key && this.points.length === points.length;
    const prior = reuse ? this.previous : [];
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    function dirty(x: number, y: number) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    if (reuse && prior.length) {
      for (let i = 0; i < points.length; i++) {
        const old = this.points[i],
          current = points[i];
        if (old[0] !== current[0] || old[1] !== current[1]) {
          dirty(...old);
          dirty(...current);
        }
      }
    }
    this.points = count ? points : [];
    this.view = key;
    const rows: Decision[] = [];
    this.previous = rows;
    const stats = { reused: 0, searched: 0 };
    function next(x: number, y: number): Offset {
      const old = prior[rows.length];
      // Fixed candidates reach 54 px along an axis. Marker clearance is 19 px
      // and badge spacing is 26 px. Recompute adaptive gaps on every change.
      const untouched = x < left - 81 || x > right + 81 || y < top - 81 || y > bottom + 81;
      if (old && old.x === x && old.y === y && untouched && (left === Infinity || !old.adaptive)) {
        stats.reused++;
        grid?.set(rows.length, [x + old.offset[0], y + old.offset[1]]);
        rows.push(old);
        return old.offset;
      }
      stats.searched++;
      // A completely reused frame needs no grid. On the first search,
      // restore every earlier obstacle before examining a candidate.
      if (indexed && !grid) {
        grid = new PointGrid();
        for (const [index, row] of rows.entries()) {
          grid.set(index, [row.x + row.offset[0], row.y + row.offset[1]]);
        }
      }
      const available = (u: number, v: number) =>
        u > box.x * scale + 13 &&
        u < (box.x + box.width) * scale - 13 &&
        v > box.y * scale + 13 &&
        v < (box.y + box.height) * scale - 13 &&
        (grid
          ? !grid.visit(u, v, 26, () => true)
          : rows.every(
              (row) => Math.hypot(u - (row.x + row.offset[0]), v - (row.y + row.offset[1])) > 26,
            ));
      const fixed = candidates.find(
        ([dx, dy]) => available(x + dx, y + dy) && neighbors.clearAt(points, x + dx, y + dy),
      );
      const offset = fixed ?? badgeGap(x, y, available, neighbors, points) ?? candidates[0];
      const u = x + offset[0],
        v = y + offset[1];
      if (!old || old.x + old.offset[0] !== u || old.y + old.offset[1] !== v) {
        if (old) {
          dirty(old.x + old.offset[0], old.y + old.offset[1]);
        }
        dirty(u, v);
      }
      grid?.set(rows.length, [u, v]);
      rows.push({ x, y, offset, adaptive: !fixed });
      return offset;
    }
    return { next, stats };
  }
}

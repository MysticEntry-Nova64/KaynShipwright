import type { Point } from './core.ts';

// Screen pixels only. The index never owns an editor object or a DOM node.
export class PointGrid {
  private cells = new Map<string, Set<number>>();
  private points: Point[] = [];
  private size = 20;
  clear() {
    this.cells.clear();
    this.points = [];
  }
  private key(screenX: number, screenY: number) {
    return Math.floor(screenX / this.size) + ',' + Math.floor(screenY / this.size);
  }
  set(pointIndex: number, [screenX, screenY]: Point) {
    const previous = this.points[pointIndex];
    if (previous) {
      const key = this.key(...previous),
        cell = this.cells.get(key)!;
      cell.delete(pointIndex);
      if (!cell.size) {
        this.cells.delete(key);
      }
    }
    this.points[pointIndex] = [screenX, screenY];
    const key = this.key(screenX, screenY);
    let cell = this.cells.get(key);
    if (!cell) {
      this.cells.set(key, (cell = new Set()));
    }
    cell.add(pointIndex);
  }
  // A bounded broad phase, then the original inclusive, radial test.
  visit(screenX: number, screenY: number, radiusPx: number, accept: (pointIndex: number) => boolean) {
    if (!(radiusPx >= 0)) {
      return false;
    }
    const cellX = Math.floor(screenX / this.size),
      cellY = Math.floor(screenY / this.size),
      cellRange = Math.ceil(radiusPx / this.size);
    const hit = (pointIndex: number) => {
      const point = this.points[pointIndex];
      return Math.hypot(screenX - point[0], screenY - point[1]) <= radiusPx && accept(pointIndex);
    };
    if (cellRange > 4 || !Number.isSafeInteger(cellX) || !Number.isSafeInteger(cellY)) {
      return this.points.some((_, pointIndex) => hit(pointIndex));
    }
    for (let offsetX = -cellRange; offsetX <= cellRange; offsetX++) {
      for (let offsetY = -cellRange; offsetY <= cellRange; offsetY++) {
        const cell = this.cells.get(cellX + offsetX + ',' + (cellY + offsetY));
        if (cell) {
          for (const pointIndex of cell) {
            if (hit(pointIndex)) {
              return true;
            }
          }
        }
      }
    }
    return false;
  }
}

// Keep the ordinary path small. A removed bridge can split a whole chain,
// so rebuild the old components and any neighbors of their moved points.
const clusterRadiusPx = 16;
export class MarkerIndex {
  private grid = new PointGrid();
  private last: Point[] = [];
  private owner = new Map<number, number[]>();
  private groups: number[][] = [];
  private cluster: (points: Point[], distance: number) => number[][];
  private threshold: number;
  constructor(cluster: (points: Point[], distance: number) => number[][], threshold = 96) {
    this.cluster = cluster;
    this.threshold = threshold;
  }
  private reset() {
    this.grid.clear();
    this.owner.clear();
    this.last = [];
    this.groups = [];
  }
  update(points: Point[]) {
    if (points.length < this.threshold) {
      if (this.last.length) {
        this.reset();
      }
      return this.cluster(points, clusterRadiusPx);
    }
    const changed: number[] = [];
    if (this.last.length === points.length) {
      points.forEach(([screenX, screenY], pointIndex) => {
        if (this.last[pointIndex][0] !== screenX || this.last[pointIndex][1] !== screenY) {
          changed.push(pointIndex);
        }
      });
      if (!changed.length) {
        return this.groups;
      }
    }
    if (!changed.length || changed.length * 4 > points.length) {
      this.rebuild(points);
    } else {
      this.repairClusters(points, changed);
    }
    return this.groups;
  }
  private rebuild(points: Point[]) {
    this.reset();
    this.last = points.map(([screenX, screenY], pointIndex) => {
      this.grid.set(pointIndex, [screenX, screenY]);
      return [screenX, screenY];
    });
    this.groups = this.cluster(points, clusterRadiusPx);
    this.remember(this.groups);
  }
  // Include each moved marker's old group before querying its new neighbors.
  private repairClusters(points: Point[], changed: readonly number[]) {
    const affected = new Set<number>();
    const include = (pointIndex: number) => {
      if (affected.has(pointIndex)) {
        return false;
      }
      const old = this.owner.get(pointIndex);
      if (old) {
        for (const member of old) {
          affected.add(member);
        }
      } else {
        affected.add(pointIndex);
      }
      return false;
    };
    for (const pointIndex of changed) {
      include(pointIndex);
      this.grid.set(pointIndex, points[pointIndex]);
      this.last[pointIndex] = [...points[pointIndex]];
    }
    for (const pointIndex of changed) {
      this.grid.visit(...points[pointIndex], clusterRadiusPx, include);
    }
    for (const pointIndex of affected) {
      this.owner.delete(pointIndex);
    }
    const ids = [...affected].sort((a, b) => a - b);
    const fresh = this.cluster(
      ids.map((pointIndex) => points[pointIndex]),
      clusterRadiusPx,
    ).map((group) => group.map((localIndex) => ids[localIndex]));
    this.remember(fresh);
    this.groups = this.groups
      .filter((group) => !affected.has(group[0]))
      .concat(fresh)
      .sort((a, b) => a[0] - b[0]);
  }
  private remember(groups: number[][]) {
    for (const group of groups) {
      for (const pointIndex of group) {
        this.owner.set(pointIndex, group);
      }
    }
  }
  visit(
    points: Point[],
    screenX: number,
    screenY: number,
    radiusPx: number,
    accept: (pointIndex: number) => boolean,
  ) {
    return this.last.length
      ? this.grid.visit(screenX, screenY, radiusPx, accept)
      : points.some(
          ([targetX, targetY], pointIndex) =>
            Math.hypot(screenX - targetX, screenY - targetY) <= radiusPx && accept(pointIndex),
        );
  }
  clearAt(points: Point[], screenX: number, screenY: number) {
    return this.last.length
      ? !this.grid.visit(screenX, screenY, 19, () => true)
      : points.every(([targetX, targetY]) => Math.hypot(screenX - targetX, screenY - targetY) > 19);
  }
}

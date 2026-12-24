export { steps, stepFor } from './steps.ts';
import { moveSlot, type Project, type Point } from './core.ts';
import { pairIndex } from './snap.ts';
import type { Selection } from './geometry.ts';

export type Pick = Selection | { kind: 'mount'; id: string };

export function delta(key: string, step: number): Point | undefined {
  switch (key) {
    case 'ArrowUp':
      return [step, 0];
    case 'ArrowDown':
      return [-step, 0];
    case 'ArrowLeft':
      return [0, step];
    case 'ArrowRight':
      return [0, -step];
  }

  return undefined;
}
// Called on a candidate owned by geometry.edit. Pointer snapping never rounds a keyboard step.
export function nudge(project: Project, selection: Pick, movement: Point, paired: boolean) {
  const hull = project.hull;
  const add = (a: number, b: number) => (b === 0 ? a : Number((a + b).toFixed(12)));
  function shift(forward: number, port: number): Point {
    return [add(forward, movement[0]), add(port, movement[1])];
  }
  switch (selection.kind) {
    case 'mount': {
      const slot = hull.weaponSlots.find((v) => v.id === selection.id);
      if (!slot) {
        throw Error('Select a mount.');
      }
      slot.locations = moveSlot(slot.locations, shift(slot.locations[0], slot.locations[1]));
      break;
    }
    case 'engine': {
      const engine = hull.engineSlots[selection.index];
      engine.location = shift(engine.location[0], engine.location[1]);
      break;
    }
    case 'shield':
      hull.shieldCenter = shift(hull.shieldCenter[0], hull.shieldCenter[1]);
      break;
    case 'vertex': {
      const boundOffset = selection.index * 2,
        mirrorIndex = paired ? pairIndex(hull.bounds, selection.index) : -1;
      const [forward, port] = shift(hull.bounds[boundOffset], hull.bounds[boundOffset + 1]);
      hull.bounds.splice(boundOffset, 2, forward, port);
      if (mirrorIndex >= 0) {
        hull.bounds.splice(2 * mirrorIndex, 2, forward, -port);
      }
      break;
    }
    default:
      throw Error('Select a position to move. Edit radii in the inspector.');
  }
}

// Connected components in screen pixels. Check only neighboring cells.
export function stacks(points: Point[], distance = 16) {
  if (!Number.isFinite(distance) || distance <= 0) {
    throw new RangeError('Expected positive marker distance');
  }
  const exact = new Map<string, number>();
  const cells = new Map<string, number[]>(),
    parents = points.map((_, pointIndex) => pointIndex);
  function root(startIndex: number): number {
    let cursor = startIndex;
    while (parents[cursor] !== cursor) {
      parents[cursor] = parents[parents[cursor]];
      cursor = parents[cursor];
    }
    return cursor;
  }
  points.forEach(([x, y], pointIndex) => {
    // Exact duplicates share all neighbors. Only their representative enters a cell.
    const keyXY = x + ',' + y,
      duplicate = exact.get(keyXY);
    if (duplicate !== undefined) {
      parents[pointIndex] = root(duplicate);
      return;
    }
    exact.set(keyXY, pointIndex);
    const cellX = Math.floor(x / distance),
      cellY = Math.floor(y / distance);
    for (let columnOffset = -1; columnOffset <= 1; columnOffset++) {
      for (let rowOffset = -1; rowOffset <= 1; rowOffset++) {
        const column = cellX + columnOffset,
          row = cellY + rowOffset;
        for (const neighborIndex of cells.get(column + ',' + row) ?? []) {
          if (Math.hypot(x - points[neighborIndex][0], y - points[neighborIndex][1]) <= distance) {
            parents[root(pointIndex)] = root(neighborIndex);
          }
        }
      }
    }
    const key = cellX + ',' + cellY;
    if (!cells.has(key)) {
      cells.set(key, []);
    }
    cells.get(key)!.push(pointIndex);
  });
  const groups = new Map<number, number[]>();
  points.forEach((_, pointIndex) => {
    const rootIndex = root(pointIndex);
    if (!groups.has(rootIndex)) {
      groups.set(rootIndex, []);
    }
    groups.get(rootIndex)!.push(pointIndex);
  });
  return [...groups.values()].filter((g) => g.length > 1);
}

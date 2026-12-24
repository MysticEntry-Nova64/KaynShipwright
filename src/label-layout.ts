// Screen pixels. No DOM, editor identity or project data.
export type Box = { x: number; y: number; w: number; h: number };
export type Anchor = { x: number; y: number; r: number };
export function intersects(first: Box, second: Box) {
  return (
    first.x < second.x + second.w &&
    first.y < second.y + second.h &&
    first.x + first.w > second.x &&
    first.y + first.h > second.y
  );
}
// Rectangles may span multiple cells, unlike the center points in PointGrid.
export class Occupancy {
  private rows = new Map<number, Map<number, Box[]>>();
  private wide: Box[] = [];
  private visit(box: Box, write: boolean) {
    const x0 = Math.floor(box.x / 48),
      x1 = Math.floor((box.x + box.w) / 48);
    const y0 = Math.floor(box.y / 48),
      y1 = Math.floor((box.y + box.h) / 48);
    if (![x0, x1, y0, y1].every(Number.isSafeInteger) || x1 - x0 > 128 || y1 - y0 > 128) {
      if (write) {
        this.wide.push(box);
      } else {
        for (const row of this.rows.values()) {
          for (const cell of row.values()) {
            if (cell.some((occupied) => intersects(occupied, box))) {
              return true;
            }
          }
        }
      }
      return false;
    }
    for (let y = y0; y <= y1; y++) {
      let row = this.rows.get(y);
      if (!row) {
        if (!write) {
          continue;
        }
        this.rows.set(y, (row = new Map()));
      }
      for (let x = x0; x <= x1; x++) {
        let bin = row.get(x);
        if (write) {
          if (!bin) {
            row.set(x, (bin = []));
          }
          bin.push(box);
        } else if (bin) {
          for (const occupied of bin) {
            if (intersects(occupied, box)) {
              return true;
            }
          }
        }
      }
    }
    return false;
  }
  add(box: Box) {
    this.visit(box, true);
  }
  blocked(box: Box) {
    return this.visit(box, false) || this.wide.some((occupied) => intersects(occupied, box));
  }
}
export type Placement = Box & { slot: number; blocked: boolean };
const dirs = [
  [1, 0],
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, -1],
  [-1, -1],
  [1, 1],
  [-1, 1],
];
export function place(
  anchor: Anchor,
  w: number,
  h: number,
  view: Box,
  used: Occupancy,
  prior = -1,
  limit = 24,
): Placement {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('Expected a positive label placement budget');
  }
  const count = Math.min(limit, 24);
  const preferred = Number.isInteger(prior) ? prior : -1;
  let best: Placement | undefined;
  for (let attempt = -1; attempt < count; attempt++) {
    const slotIndex = attempt === -1 ? preferred : attempt;
    if (slotIndex < 0 || slotIndex >= count || attempt === preferred) {
      continue;
    }
    const [dx, dy] = dirs[slotIndex % 8],
      pad = anchor.r + 4 + Math.floor(slotIndex / 8) * 17;
    const x = anchor.x + dx * pad + ((dx - 1) * w) / 2,
      y = anchor.y + dy * pad + ((dy - 1) * h) / 2;
    const candidate = {
      x: Math.max(view.x, Math.min(view.x + view.w - w, x)),
      y: Math.max(view.y, Math.min(view.y + view.h - h, y)),
      w,
      h,
      slot: slotIndex,
      blocked: false,
    };
    if (!best || slotIndex === 0) {
      best = candidate;
    }
    if (!used.blocked(candidate)) {
      return candidate;
    }
  }
  return { ...best!, blocked: true };
}
// End a leader at the nearest box edge. Ignore close labels and reject
// proposed routes through occupied text, controls and other markers.
export function leader(anchor: Anchor, box: Box, used: Occupancy) {
  const x = Math.max(box.x, Math.min(box.x + box.w, anchor.x)),
    y = Math.max(box.y, Math.min(box.y + box.h, anchor.y));
  const distancePx = Math.hypot(x - anchor.x, y - anchor.y);
  if (distancePx < anchor.r + 10 || distancePx > 100) {
    return;
  }
  const dx = (x - anchor.x) / distancePx,
    dy = (y - anchor.y) / distancePx;
  for (let stepPx = anchor.r + 2; stepPx < distancePx; stepPx += 3) {
    if (used.blocked({ x: anchor.x + stepPx * dx - 1.5, y: anchor.y + stepPx * dy - 1.5, w: 3, h: 3 })) {
      return;
    }
  }
  return [anchor.x + dx * anchor.r, anchor.y + dy * anchor.r, x, y];
}

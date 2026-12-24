import { Occupancy, place, leader, type Anchor, type Box, type Placement } from './label-layout.ts';

type Decision = {
  x: number;
  y: number;
  r: number;
  w: number;
  h: number;
  rank: number;
  limit: number;
  box?: Placement;
  line?: Box;
};
const same = (a: Box, b: Box) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

// Replay the priority order. A previous rejection stays valid until a blocker
// disappears in the search footprint. Higher-priority changes propagate forward.
export class DensityLayout {
  private markers: Box[] = [];
  private last: Decision[] = [];
  private key = '';
  begin(view: Box, key: string, markers: Box[], count: number) {
    const used = new Occupancy(),
      vacant = new Occupancy(),
      pinned = new Occupancy();
    // A changed tail cannot influence earlier decisions. Recheck each row
    // against current obstacles and propagate vacancies in priority order.
    const fresh = this.key !== key || count === 0 || this.last.length === 0;
    const previous = fresh ? [] : this.last;
    const stats = { examined: 0, searched: 0, reused: 0, deferred: 0, fresh };
    if (!fresh) {
      for (let i = 0; i < this.markers.length; i++) {
        const m = this.markers[i];
        if (!markers[i] || !same(m, markers[i])) {
          vacant.add(m);
        }
      }
    }
    this.markers = markers;
    for (const m of markers) {
      used.add(m);
    }
    this.key = key;
    const decisions = (this.last = [] as Decision[]);
    function next(a: Anchor, w: number, h: number, rank: number, prior: number, limit: number) {
      const old = previous[stats.examined++];
      const row: Decision = { x: a.x, y: a.y, r: a.r, w, h, rank, limit };
      decisions.push(row);
      const unchanged =
        old &&
        old.x === a.x &&
        old.y === a.y &&
        old.r === a.r &&
        old.w === w &&
        old.h === h &&
        old.rank === rank &&
        old.limit === limit;
      const pinnedName = rank >= 2;
      let b: Placement | undefined;
      if (unchanged && !pinnedName) {
        if (old.box && old.box.slot === prior && !used.blocked(old.box)) {
          b = old.box;
        } else if (!old.box) {
          const reach = a.r + 4 + 17 * Math.floor((limit - 1) / 8);
          // Clamping at the viewport edge can move an otherwise distant candidate.
          const x = Math.max(view.x, Math.min(a.x, view.x + view.w));
          const y = Math.max(view.y, Math.min(a.y, view.y + view.h));
          if (
            !vacant.blocked({
              x: x - w - reach,
              y: y - h - reach,
              w: 2 * (w + reach),
              h: 2 * (h + reach),
            })
          ) {
            stats.reused++;
            stats.deferred++;
            return;
          }
        }
      }
      if (b) {
        stats.reused++;
      } else {
        stats.searched++;
        const candidate = place(a, w, h, view, used, prior, limit);
        if (!candidate.blocked && w <= view.w && h <= view.h) {
          b = candidate;
        } else if (pinnedName) {
          b = place(a, w, h, view, pinned, prior);
        }
      }
      if (old?.box && (!b || !same(old.box, b))) {
        vacant.add(old.box);
      }
      if (!b) {
        if (old?.line) {
          vacant.add(old.line);
        }
        stats.deferred++;
        return;
      }
      row.box = b;
      if (pinnedName) {
        pinned.add(b);
      }
      const route = leader(a, b, used);
      if (route) {
        const [u, v, r, t] = route;
        row.line = {
          x: Math.min(u, r) - 1,
          y: Math.min(v, t) - 1,
          w: Math.abs(u - r) + 2,
          h: Math.abs(v - t) + 2,
        };
        used.add(row.line);
      }
      if (old?.line && (!row.line || !same(old.line, row.line))) {
        vacant.add(old.line);
      }
      used.add(b);
      return { b, route };
    }
    return { next, stats };
  }
}

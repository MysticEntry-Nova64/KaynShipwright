import type { Point } from './core';
import { traceArtwork } from './auto-outline';
import {
  alignment,
  closestContact,
  radius,
  projectTrace,
  resolveDrag,
  type Match,
  type Mode,
} from './precision';
import type { Pose } from './transforms';
import type { Picture } from './reference-model';

type Target = { pose: Pose; pic: Picture; identity: object };
const traces = new WeakMap<Picture, { url: string; result: Promise<Point[]> }>();
function trace(pic: Picture) {
  const cached = traces.get(pic);
  if (cached?.url === pic.image) {
    return cached.result;
  }
  const result = traceArtwork(pic, 'guide')
    .then(({ result: traceResult, w, h }) => {
      if (traceResult.method !== 'contour') {
        return [];
      }
      return traceResult.points.map(([x, y]): Point => [x / w, y / h]);
    })
    .catch(() => [] as Point[]);
  traces.set(pic, { url: pic.image, result });
  return result;
}
export function installPrecision(
  host: HTMLElement,
  repaint: () => void,
  apply: (change: Partial<Pose>) => void,
) {
  host.className = 'precision';
  host.innerHTML = `<div><label>Snap <select aria-label="Snap mode">
 <option value="free">Free</option><option value="axes">Axes</option><option value="touch">Edge to edge</option><option value="edge">Pivot to edge</option>
 <option value="1">1 unit</option><option value="0.5">½ unit</option></select></label>
 <label>Target <select aria-label="Alignment target"></select></label>
 <span>Align</span><button data-match="x" title="Match horizontal position" aria-label="Align X">X</button>
 <button data-match="y" title="Match vertical position" aria-label="Align Y">Y</button>
 <button data-match="both" title="Match both coordinates">Center</button>
 <button data-match="angle" title="Match rotation">Angle</button>
 <button data-match="edge" title="Place pivot on nearest traced edge">Edge</button></div>
 <output role="status"></output>`;
  const [mode, picker] = host.querySelectorAll('select');
  const output = host.querySelector('output')!;
  const buttons = [...host.querySelectorAll('button')];
  let targets: Target[] = [],
    target: Target | undefined,
    selected: Pose | undefined,
    enabled = false;
  let movingPic: Picture | undefined,
    mobile: Point[] = [],
    contactPoint: number[] | undefined;
  let edges: number[] = [],
    loading = false,
    epoch = 0,
    hit = '',
    moving = false,
    alt = false;
  const status = (s: string) => {
    if (output.textContent !== s) {
      output.textContent = s;
    }
  };
  function touching(x: number, y: number) {
    if (!movingPic || !selected || !mobile.length) {
      return;
    }
    return closestContact(projectTrace(mobile, movingPic.hull, { ...selected, x, y }), edges);
  }
  function refresh() {
    const touch = mode.value === 'touch',
      showEdge = touch || mode.value === 'edge';
    if (buttons[4].textContent !== (touch ? 'Touch' : 'Edge')) {
      buttons[4].textContent = touch ? 'Touch' : 'Edge';
    }
    buttons[4].title = touch
      ? 'Bring the closest sides into contact along X or Y'
      : 'Place pivot on nearest traced edge';
    for (const b of buttons) {
      b.disabled = !enabled || (b.dataset.match === 'edge' && (!edges.length || !showEdge));
    }
    buttons[4].hidden = !showEdge;
    if (!enabled) {
      return status('Select an unlocked, visible layer or section to align.');
    }
    if (alt) {
      return status('Alt · Free movement');
    }
    if (hit) {
      return status('Snapped · ' + hit + '   /   Hold Alt to bypass');
    }
    if (showEdge) {
      if (loading) {
        return status('Tracing visible artwork…');
      }
      if (!edges.length) {
        return status('No reliable contour · free movement. Choose another target or Axes.');
      }
      if (touch) {
        return status('Estimated edges · Snap within 9 px or choose Touch. Hold Alt to bypass.');
      }
      return status('Estimated edge · Pivot snaps within 9 px. Edge aligns immediately. Alt bypasses.');
    }
    status(
      mode.value === 'free'
        ? 'Free movement · Align matches the selected target.'
        : mode.value === 'axes'
          ? 'Match X or Y within 9 px · Hold Alt for free movement.'
          : 'Grid in hull units · Hold Alt for free movement.',
    );
  }
  function prepare() {
    const ticket = ++epoch,
      t = target;
    loading = false;
    mobile = [];
    contactPoint = undefined;
    edges = [];
    hit = '';
    moving = false;
    alt = false;
    const touch = mode.value === 'touch';
    if (enabled && t && (touch || mode.value === 'edge')) {
      loading = true;
      Promise.all([trace(t.pic), touch && movingPic ? trace(movingPic) : Promise.resolve([])]).then(
        ([points, own]) => {
          if (ticket !== epoch) {
            return;
          }
          mobile = own;
          edges = touch && !own.length ? [] : projectTrace(points, t.pic.hull, t.pose);
          loading = false;
          refresh();
          repaint();
        },
      );
    }
    refresh();
  }
  mode.onchange = () => {
    prepare();
    repaint();
  };
  picker.onchange = () => {
    target = targets[picker.selectedIndex];
    prepare();
    repaint();
  };
  for (const b of buttons) {
    b.onclick = () => {
      if (!enabled || !selected || !target) {
        return;
      }
      const action = b.dataset.match as Match;
      let change: Partial<Pose> | undefined;
      if (action === 'edge' && mode.value === 'touch') {
        const snap = touching(selected.x, selected.y);
        if (!snap) {
          status('Move closer until the outlines overlap along X or Y.');
          return;
        }
        change = snap.axis === 0 ? { x: selected.x + snap.delta } : { y: selected.y + snap.delta };
      } else {
        change = alignment(selected, target.pose, action, edges);
      }
      if (change?.x !== undefined && action === 'edge') {
        change.x = Math.round(change.x * 10000) / 10000;
      }
      if (change?.y !== undefined && action === 'edge') {
        change.y = Math.round(change.y * 10000) / 10000;
      }
      if (!change) {
        return;
      }
      if (Object.values(change).some((n) => !Number.isFinite(n) || Math.abs(n) > 9999)) {
        status('Outside the supported position range.');
        return;
      }
      if (Object.entries(change).every(([k, n]) => (selected![k as keyof Pose] ?? 0) === n)) {
        status('Already aligned.');
        return;
      }
      apply(change);
      status('Aligned · ' + b.textContent + '  /  ' + picker.selectedOptions[0].textContent);
    };
  }
  return {
    update(p: Pose | undefined, items: Target[], pic?: Picture) {
      movingPic = pic;
      const previous = target?.identity;
      selected = p;
      enabled = !!p;
      targets = items;
      target = items.find((a) => a.identity === previous) ?? items[0];
      picker.replaceChildren(
        ...items.map((a, i) => new Option((i ? i + ' · ' : 'Hull · ') + a.pic.hull.hullName, String(i))),
      );
      picker.selectedIndex = items.indexOf(target);
      picker.disabled = items.length < 2;
      prepare();
    },
    move(raw: Point, zoom: number, bypass: boolean, round: (n: number) => number) {
      const result = resolveDrag(raw, mode.value as Mode, target!.pose, edges, zoom, bypass);
      contactPoint = undefined;
      if (mode.value === 'touch' && !bypass) {
        const snap = touching(round(raw[0]), round(raw[1]));
        if (snap && Math.abs(snap.delta) * zoom <= radius) {
          result.x = round(raw[0]) + (snap.axis === 0 ? snap.delta : 0);
          result.y = round(raw[1]) + (snap.axis === 1 ? snap.delta : 0);
          result.hit = 'Contact';
          contactPoint = snap.point;
        }
      }
      moving = true;
      if (hit !== result.hit || alt !== bypass) {
        hit = result.hit;
        alt = bypass;
        refresh();
      }
      const value = (n: number, snap: boolean) =>
        Math.abs(n) > 9999 ? Math.sign(n) * 9999 : snap ? Math.round(n * 10000) / 10000 : round(n);
      return { x: value(result.x, !!hit && hit !== 'Y'), y: value(result.y, !!hit && hit !== 'X') };
    },
    release() {
      contactPoint = undefined;
      hit = '';
      moving = alt = false;
      refresh();
    },
    draw(
      c: CanvasRenderingContext2D,
      z: number,
      originX = c.canvas.width / 2,
      originY = c.canvas.height / 2,
    ) {
      if (!enabled || !target || !selected || alt || mode.value === 'free') {
        return;
      }
      const w = c.canvas.width,
        h = c.canvas.height,
        t = target.pose,
        p = selected;
      const x = originX + t.x * z,
        y = originY - t.y * z;
      c.save();
      c.lineWidth = 1.5;
      c.strokeStyle = '#7df2db';
      c.setLineDash([6, 4]);
      if ((mode.value === 'edge' || mode.value === 'touch') && edges.length) {
        c.beginPath();
        for (let i = 0; i < edges.length; i += 2) {
          c.lineTo(originX + edges[i] * z, originY - edges[i + 1] * z);
        }
        c.closePath();
        c.stroke();
      }
      if (mode.value === 'axes') {
        for (const axis of ['X', 'Y']) {
          c.strokeStyle = hit.includes(axis) ? '#ffe198' : '#79dccb';
          c.beginPath();
          if (axis === 'X') {
            c.moveTo(x, 0);
            c.lineTo(x, h);
          } else {
            c.moveTo(0, y);
            c.lineTo(w, y);
          }
          c.stroke();
        }
      }
      if (mode.value === 'touch' && movingPic && edges.length) {
        const outline = projectTrace(mobile, movingPic.hull, p);
        c.strokeStyle = '#ffdc8a';
        c.beginPath();
        for (let i = 0; i < outline.length; i += 2) {
          c.lineTo(originX + outline[i] * z, originY - outline[i + 1] * z);
        }
        c.closePath();
        c.stroke();
      }
      if (moving || mode.value === 'edge') {
        c.setLineDash([]);
        c.strokeStyle = hit ? '#ffe198' : '#e6f4ff';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(
          originX + (contactPoint?.[0] ?? p.x) * z,
          originY - (contactPoint?.[1] ?? p.y) * z,
          7,
          0,
          Math.PI * 2,
        );
        c.stroke();
      }
      c.restore();
    },
  };
}

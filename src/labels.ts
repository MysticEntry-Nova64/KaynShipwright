import { mountGeometry } from './svg-patch';
import { DensityLayout } from './density';
import { intersects, type Box, type Anchor } from './label-layout';
const ns = 'http://www.w3.org/2000/svg';
const num = (element: Element, attribute: string) => Number(element.getAttribute(attribute));
function set(element: Element, attribute: string, value: string) {
  if (element.getAttribute(attribute) !== value) {
    element.setAttribute(attribute, value);
  }
}
type Info = { value: string; width: number; height: number; left: number; top: number; slot: number };
export function installLabels(svg: SVGSVGElement, viewport: import('./viewport').Viewport) {
  const preferred = new WeakMap<Element, { value: string; slot: number }>();
  const metrics = new WeakMap<SVGTextElement, Info>();
  let pending = 0;
  let previousView = '';
  let layout = new DensityLayout();
  function arrange() {
    if (pending) {
      cancelAnimationFrame(pending);
      pending = 0;
    }
    const current = viewport.read();
    if (!current) {
      return;
    }
    const { scale: s, view } = current;
    if (view.w < 20 || view.h < 20) {
      return;
    }
    const obstacles: Box[] = [];
    const block = (x: number, y: number, r: number) => {
      const b = { x: x - r, y: y - r, w: 2 * r, h: 2 * r };
      if (intersects(b, view)) {
        obstacles.push(b);
      }
    };
    const texts = svg.querySelectorAll<SVGTextElement>('[data-slot] text,.geometry-label');
    const rows: { n: SVGTextElement; info: Info; rank: number; a: Anchor; x: number; y: number }[] = [];
    const skipped: SVGTextElement[] = [];
    const old = svg.querySelector('#labelLeaders');
    if (!texts.length) {
      old?.remove();
      layout = new DensityLayout();
      return;
    }
    // Batch reads before writes. Measure local glyph bounds once per live label.
    const markers = new Map<Element, Anchor>();
    const geometry = new Map<string, Element>();

    collectMarkers(svg, s, block, markers, geometry);
    const bounds = { x: view.x - 4, y: view.y - 4, w: view.w + 8, h: view.h + 8 };
    const active = document.activeElement;
    for (const n of texts) {
      const parent = n.parentElement!,
        m = markers.get(parent);
      // A grouped mount can be suppressed without reading either text coordinate.
      let x = 0,
        y = 0;
      if (!m) {
        x = num(n, 'x');
        y = num(n, 'y');
      }
      const owner = m ? parent : geometry.get(markerKey(x, y));
      const rank =
        owner === active
          ? 5
          : owner?.getAttribute('aria-pressed') === 'true'
            ? 3
            : owner?.matches(':hover')
              ? 4
              : !m
                ? 1
                : 0;
      const grouped = n.getAttribute('display') === 'none';
      const reveal = grouped && rank >= 2;
      if (!reveal && n.style.display) {
        n.style.removeProperty('display');
      }
      if (grouped && !reveal) {
        if (n.hasAttribute('data-density')) {
          n.removeAttribute('data-density');
        }
        if (n.hasAttribute('visibility')) {
          n.removeAttribute('visibility');
        }
        continue;
      }
      if (reveal && n.style.display !== 'inline') {
        n.style.display = 'inline';
      }
      if (m) {
        x = num(n, 'x');
        y = num(n, 'y');
      }
      const a = m ?? { x: (x - 5) * s, y: (y + 5) * s, r: Math.max(6, 4 * s) };
      const value = n.textContent ?? '';
      let info = metrics.get(n);
      if (!info || info.value !== value || info.width === 0) {
        const b = n.getBBox();
        const last = preferred.get(parent);
        info = {
          value,
          width: b.width,
          height: b.height,
          left: b.x - x,
          top: b.y - y,
          slot: m && last?.value === value ? last.slot : -1,
        };
        metrics.set(n, info);
      }
      // Do not pull captions from distant objects onto the viewport border.
      // Preserve intersecting markers, their natural text extent and active picks.
      if (rank < 2) {
        const natural = {
          x: (x + info.left) * s,
          y: (y + info.top) * s,
          w: info.width * s,
          h: info.height * s,
        };
        if (
          !intersects(bounds, { x: a.x - a.r, y: a.y - a.r, w: 2 * a.r, h: 2 * a.r }) &&
          !intersects(bounds, natural)
        ) {
          skipped.push(n);
          continue;
        }
      }
      rows.push({ n, info, rank, a, x, y });
    }
    rows.sort((a, b) => b.rank - a.rank);
    const paths: string[] = [];
    const viewKey = [s, view.x, view.y, view.w, view.h, svg.dataset.tool].join('|');
    const reanchor = viewKey !== previousView;
    previousView = viewKey;
    const frame = layout.begin(view, viewKey, obstacles, rows.length);
    const crowded = rows.length > 96;
    for (const { n, info, rank, a, x, y } of rows) {
      const factor = Math.min(Math.max(s, rank > 1 ? 2.45 : 2.1), rank > 1 ? 3.2 : 2.8);
      const w = info.width * factor + 6,
        h = info.height * factor + 3;
      const budget = crowded && rank === 0 ? 8 : 24;
      if (reanchor) {
        info.slot = -1;
      }
      const result = frame.next(a, w, h, rank, info.slot, budget);
      if (!result) {
        set(n, 'visibility', 'hidden');
        set(n, 'data-density', 'deferred');
        continue;
      }
      const { b, route } = result;
      if (n.hasAttribute('data-density')) {
        n.removeAttribute('data-density');
      }
      if (!b.blocked && info.slot !== b.slot) {
        info.slot = b.slot;
        if (rank >= 2) {
          preferred.set(n.parentElement!, { value: info.value, slot: b.slot });
        }
      }
      if (route) {
        const [u, v, r, t] = route;
        paths.push('M' + u / s + ' ' + v / s + 'L' + r / s + ' ' + t / s);
      }
      const k = factor / s;
      const dx = (b.x + 3) / s - (x + info.left) * k,
        dy = (b.y + 1.5) / s - (y + info.top) * k;
      set(n, 'transform', 'matrix(' + k + ' 0 0 ' + k + ' ' + dx + ' ' + dy + ')');
      if (n.hasAttribute('visibility')) {
        n.removeAttribute('visibility');
      }
    }
    for (const n of skipped) {
      if (n.hasAttribute('data-density')) {
        n.removeAttribute('data-density');
      }
      set(n, 'visibility', 'hidden');
    }
    if (svg.hasAttribute('data-track-layout')) {
      set(svg, 'data-track-layout', JSON.stringify(frame.stats));
    }
    if (!paths.length) {
      old?.remove();
      return;
    }
    const lines = old ?? document.createElementNS(ns, 'path');
    if (!old) {
      lines.id = 'labelLeaders';
      set(lines, 'pointer-events', 'none');
      set(lines, 'aria-hidden', 'true');
      set(lines, 'stroke', '#91b8cb');
      set(lines, 'stroke-opacity', '.8');
      set(lines, 'vector-effect', 'non-scaling-stroke');
      set(lines, 'fill', 'none');
      svg.append(lines);
    }
    set(lines, 'd', paths.join(''));
  }
  function queue(e: Event) {
    if (pending || !(e.target instanceof Element)) {
      return;
    }
    const marker = e.target.closest('[data-slot],[data-geometry]');
    if (!marker) {
      return;
    }
    // Moving between a mount's line and shape leaves its hover priority intact.
    if (e instanceof MouseEvent && e.relatedTarget instanceof Node && marker.contains(e.relatedTarget)) {
      return;
    }
    pending = requestAnimationFrame(arrange);
  }
  for (const evt of ['focusin', 'focusout', 'pointerover', 'pointerout']) {
    svg.addEventListener(evt, queue);
  }
  document.getElementById('mass')?.addEventListener('click', () => {
    if (!pending) {
      pending = requestAnimationFrame(arrange);
    }
  });
  return arrange;
}

const markerKey = (x: number, y: number) => Math.round(x * 1e5) + ',' + Math.round(y * 1e5);
function collectMarkers(
  svg: SVGSVGElement,
  scale: number,
  block: (x: number, y: number, radius: number) => void,
  markers: Map<Element, Anchor>,
  geometry: Map<string, Element>,
) {
  for (const node of svg.querySelectorAll('[data-slot],[data-handle],[data-geometry]')) {
    const cached = mountGeometry.get(node);
    if (cached) {
      const x = cached.x * scale,
        y = cached.y * scale,
        r = Math.max(5, cached.r * scale + 1, node.getAttribute('aria-pressed') === 'true' ? 11 : 0);
      block(x, y, r);
      markers.set(node, { x, y, r });
      continue;
    }
    const shape = node.hasAttribute('data-slot') ? node.firstElementChild! : node;
    const x = (num(shape, 'cx') || num(shape, 'x') + num(shape, 'width') / 2) * scale;
    const y = (num(shape, 'cy') || num(shape, 'y') + num(shape, 'height') / 2) * scale;
    const radius = node.matches('.lidar-dish,.system-emitter')
      ? 6
      : num(shape, 'r') || num(shape, 'width') / 2;
    const r = Math.max(5, radius * scale + 1, node.getAttribute('aria-pressed') === 'true' ? 11 : 0);
    block(x, y, r);
    markers.set(node, { x, y, r });
    if (node.hasAttribute('data-geometry')) {
      geometry.set(markerKey(x / scale + 5, y / scale - 5), node);
    }
  }
  for (const g of svg.querySelectorAll<SVGGElement>('[data-stack],#centerMark')) {
    const t = g.transform.baseVal.getItem(0).matrix,
      c = g.querySelector('circle');
    block(t.e * scale + (c ? num(c, 'cx') : 0), t.f * scale + (c ? num(c, 'cy') : 0), 14);
  }
}

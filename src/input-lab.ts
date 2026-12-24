import type { Point } from './core';
import type { MarkerIndex } from './spatial';
import { inputTarget } from './hit-area';

type Frame = {
  points: Point[];
  marks: { node: Element; name: string }[];
  index: MarkerIndex;
  scale: number;
};
function label(node: Element | null) {
  const n = node?.closest('[data-slot],[data-stack],[data-handle],[data-geometry]');
  return (
    n?.getAttribute('data-slot') ??
    n?.getAttribute('data-handle') ??
    n?.getAttribute('data-geometry') ??
    (n ? 'Picker' : 'Canvas')
  );
}
export function inspector(svg: SVGSVGElement) {
  const launch = new URLSearchParams(location.search).get('input');
  if (!launch) {
    return;
  }
  const layer = document.createElement('canvas');
  layer.id = 'inputDiagnostics';
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '50' });
  const ctx = layer.getContext('2d')!;
  let frame: Frame | undefined,
    mode = launch,
    raf = 0,
    active = false,
    reason = 'Hover',
    raw = '—',
    chosen = '—';
  let x = 0,
    y = 0,
    held = false,
    buttons = 0,
    inside = false,
    history = false;
  let frozen = false,
    lastDraw = 0;
  const path: Point[] = [],
    log: unknown[] = [],
    recent: string[] = [];
  function record(kind: string, data: unknown) {
    if (mode === 'off') {
      return;
    }
    if (log.length >= 512) {
      log.splice(0, 128);
    }
    log.push([Date.now(), kind, data]);
  }
  function schedule() {
    if (!raf && !frozen && mode === 'overlay') {
      raf = requestAnimationFrame(draw);
    }
  }
  function modeChange() {
    frozen = false;
    window.dispatchEvent(new CustomEvent('lab-mode', { detail: mode }));
    layer.remove();
    if (mode !== 'overlay') {
      if (raf) {
        cancelAnimationFrame(raf);
      }
      raf = 0;
      layer.width = layer.height = 0;
    }
    if (mode === 'overlay') {
      document.body.append(layer);
      schedule();
    }
    if (mode === 'off') {
      log.length = path.length = recent.length = 0;
      reason = 'Hover';
      active = held = false;
      raw = chosen = '—';
    }
  }
  function draw() {
    raf = 0;
    if (mode !== 'overlay' || frozen) {
      return;
    }
    const now = performance.now();
    if (now - lastDraw < 30) {
      schedule();
      return;
    }
    lastDraw = now;
    const d = devicePixelRatio,
      w = innerWidth,
      h = innerHeight;
    if (layer.width !== Math.round(w * d) || layer.height !== Math.round(h * d)) {
      layer.width = Math.round(w * d);
      layer.height = Math.round(h * d);
      layer.style.width = w + 'px';
      layer.style.height = h + 'px';
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!frame || document.querySelector('dialog[open]')) {
      return;
    }
    const m = svg.getScreenCTM(),
      r = svg.getBoundingClientRect();
    if (!m || r.width < 220 || r.height < 165) {
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.width, r.height);
    ctx.clip();
    const u = x - m.e,
      v = y - m.f;
    let count = 0,
      min = Infinity;
    function circle(a: number, b: number, radius: number, color: string) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(a, b, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    const { points, index, marks } = frame;
    if (inside) {
      const gx = Math.floor(u / 20) * 20 + m.e,
        gy = Math.floor(v / 20) * 20 + m.f;
      ctx.strokeStyle = '#c398ff77';
      for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
          ctx.strokeRect(gx + i * 20, gy + j * 20, 20, 20);
        }
      }
      index.visit(points, u, v, 48, (i) => {
        const [a, b] = points[i],
          dist = Math.hypot(u - a, v - b);
        const color = dist > 7 ? '#ccadff99' : marks[i].name === chosen ? '#68ffbc' : '#ffce68';
        circle(a + m.e, b + m.f, 7, color);
        if (dist <= 7) {
          min = Math.min(min, dist);
          count++;
          const n = marks[i].node;
          const box = (n.hasAttribute('data-slot') ? n.firstElementChild : n)?.getBoundingClientRect();
          if (box) {
            ctx.strokeStyle = '#e2f5ff';
            ctx.strokeRect(box.x, box.y, box.width, box.height);
          }
        }
        return false;
      });
      ctx.beginPath();
      for (const [a, b] of path) {
        ctx.lineTo(a, b);
      }
      ctx.strokeStyle = '#5eafff';
      ctx.stroke();
      circle(x, y, 3, 'white');
    }
    const width = Math.min(265, r.width - 24);
    const bx = inside && x < r.left + width + 28 ? r.right - width - 12 : r.left + 12,
      by = r.top + 10;
    ctx.fillStyle = '#141821f5';
    ctx.beginPath();
    ctx.roundRect(bx, by, width, 158 + (history ? recent.length * 21 : 0), 9);
    ctx.fill();
    ctx.strokeStyle = '#606978';
    ctx.stroke();
    const text = (s: string, n: number, color = '#eef1fa') => {
      ctx.fillStyle = color;
      ctx.fillText(s, bx + 13, by + 21 + n * 21, width - 26);
    };
    ctx.font = 'bold 12px Segoe UI';
    text('INPUT    /    ' + (svg.dataset.tool || 'canvas').toUpperCase(), 0, '#ffdc90');
    ctx.font = '13px Segoe UI';
    text('Painted     ' + raw, 1);
    text('Resolved   ' + chosen, 2, '#83ebbe');
    text('Within 7 px     ' + count + (count ? '     ·     nearest ' + min.toFixed(1) + ' px' : ''), 3);
    text(
      reason + '   ·   ' + (held ? 'Captured' : 'Free'),
      4,
      held ? '#85c9ff' : /lost|cancel|reject|released/i.test(reason) ? '#ff9898' : '#c4cbd7',
    );
    text(Math.round(x) + ' × ' + Math.round(y) + '     ·     buttons ' + buttons, 5);
    text('F8 Modes    F9 History    F10 Freeze', 6, '#aab5cb');
    if (history) {
      recent.forEach((s, i) => text(s, i + 7));
    }
    ctx.restore();
  }
  function pointer(e: PointerEvent) {
    if (mode === 'off') {
      return;
    }
    const node = e.target instanceof Element ? e.target : null,
      on = !!node && svg.contains(node);
    if (!on && !active) {
      if (inside) {
        inside = false;
        schedule();
      }
      return;
    }
    x = e.clientX;
    y = e.clientY;
    buttons = e.buttons;
    inside = on;
    if (e.type === 'pointerdown') {
      active = true;
      path.length = 0;
      reason = 'Press';
      raw = label(node);
      chosen = raw;
    }
    if (reason === 'Hover' && on) {
      raw = label(node);
    }
    held = svg.hasPointerCapture(e.pointerId);
    record(e.type, [x, y, e.pointerId, buttons, held, label(node), document.hasFocus()]);
    if (active) {
      path.push([x, y]);
      if (path.length > 48) {
        path.shift();
      }
    }
    if (e.type === 'pointerup' || e.type === 'pointercancel' || e.type === 'lostpointercapture') {
      active = false;
    }
    schedule();
  }
  for (const name of [
    'pointermove',
    'pointerdown',
    'pointerup',
    'pointercancel',
    'lostpointercapture',
    'gotpointercapture',
  ]) {
    window.addEventListener(name, pointer as EventListener, true);
  }
  window.addEventListener('keydown', (e) => {
    if (e.repeat) {
      return;
    }
    if (e.key === 'F10' && mode === 'overlay' && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      frozen = !frozen;
      if (frozen) {
        const r = svg.getBoundingClientRect();
        ctx.fillStyle = '#ffdc90';
        ctx.fillRect(r.left + 8, r.bottom - 32, 268, 24);
        ctx.fillStyle = '#13131b';
        ctx.font = 'bold 13px Segoe UI';
        ctx.fillText('Diagnostics frozen only   ·   F10 to resume', r.left + 16, r.bottom - 15);
      } else {
        schedule();
      }
      return;
    }
    if (e.key === 'F9') {
      e.preventDefault();
      history = !history;
      schedule();
      return;
    }
    if (e.key !== 'F8') {
      return;
    }
    e.preventDefault();
    mode = mode === 'overlay' ? 'record' : mode === 'record' ? 'off' : 'overlay';
    modeChange();
    const status = document.getElementById('status');
    if (status) {
      status.textContent = 'Input diagnostics · ' + mode + ' · F8 cycles modes';
    }
  });
  window.addEventListener('resize', () => {
    frozen = false;
    schedule();
  });
  document.addEventListener('close', schedule, true);
  Object.assign(window, { __labInput: () => ({ mode, frozen, reason, chosen, raw, log }) });
  modeChange();
  return {
    resolved(e: MouseEvent) {
      chosen = label(inputTarget(e));
      record('resolved', chosen);
      schedule();
    },
    frame(next: Frame | undefined) {
      frame = next;
      schedule();
    },
    state(s: string, id: number, captured: boolean) {
      if (mode === 'off') {
        return;
      }
      held = captured;
      reason = s;
      active = captured;
      record('gesture', [s, id, captured]);
      recent.push(Math.round(performance.now()) + ' ms   ·   ' + s + '   #' + id);
      if (recent.length > 5) {
        recent.shift();
      }
      schedule();
    },
  };
}

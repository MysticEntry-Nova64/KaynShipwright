import { setHidden } from './control-state.ts';
import { inputTarget } from './hit-area';
import { CanvasFrame, setCaption } from './canvas-frame';
import { defensePanel } from './defense-ui';

import { installToolActions } from './tool-actions';
import { survivingSelection } from './tool-catalog';
import { renderContext, explainField } from './geometry-context';
import { fitScan, scanFor } from './scan-radius';
import { adjust, pairIndex } from './snap';
import { outlineForProject } from './auto-outline';
import { choosePackageMetadata } from './package-dialog';
import { type Project, type Point, copyProject, toGame, toScreen, validate } from './core';

import { previewPNG } from './preview';
import { type Selection, edit } from './geometry';

import type { GestureController } from './gesture';
import { tools, type Tool } from './action-map';
interface Host {
  clearGroup: () => void;
  historyKey: () => Project;
  chooseTool: (value: Tool) => void;
  gestures: GestureController;
  invalidate: () => void;
  svg: SVGSVGElement;
  get: () => Project;
  set: (p: Project) => void;
  commit: (structural?: string, replace?: Project) => void;
  reveal: () => void;
  revealTools: () => void;
  mount: () => string;
  selectMount: (id: string) => void;
  placeMount: (q: Point, emitter?: boolean | 'dish') => void;
  revision: () => number;
  document: () => object;
  draw: () => void;
  preview: () => void;
  render: () => void;
  status: (s: string) => void;
  save: (name: string, text: string) => Promise<boolean>;
}
const NS = 'http://www.w3.org/2000/svg';
export function installGeometry(host: Host) {
  const $ = (id: string) => document.getElementById(id)!;
  const input = (id: string) => $(id) as HTMLInputElement;
  const snap = document.getElementById('outlineSnap') as HTMLSelectElement,
    pair = document.getElementById('pair') as HTMLInputElement;
  const note = document.getElementById('snapNote')!;
  let cache: { image: string; key: string; points: number[] } | undefined,
    loading = '';
  const refreshEdge = () => {
    if (snap.value !== 'edge') {
      note.textContent = 'Collision bounds · Alt for free drag';
      return;
    }
    const p = host.get(),
      h = p.hull,
      key = JSON.stringify([h.width, h.height, h.center]);
    if (cache?.image === p.image && cache.key === key) {
      note.textContent = 'Estimated edge · 9 px · Alt to bypass';
      return;
    }
    if (loading) {
      return;
    }
    loading = key;
    note.textContent = 'Reading visible edge…';
    const frozen = copyProject(p);
    outlineForProject(frozen)
      .then(({ bounds }) => {
        cache = { image: frozen.image, key, points: bounds };
        loading = '';
        refreshEdge();
      })
      .catch(() => {
        loading = '';
        snap.value = '0';
        note.textContent = 'No usable edge. Free drag restored.';
      });
  };
  snap.onchange = refreshEdge;
  let selection: Selection | null = null,
    drag: {
      selection: Selection;
      before: Project;
      draft?: Project;
      start: Point;
      partner: number;
      edges: number[];
      moved: boolean;
    } | null = null;
  const actions = installToolActions({
    ...host,
    selection: () => selection,
    select: (s) => {
      selection = s;
    },
    edit: perform,
  });
  const mode = () => input('editTool').value;
  const menu = $('geometryMenu');
  const round = (n: number) => Math.round(n * 10) / 10;
  const screenPoint = (event: MouseEvent, matrix = host.svg.getScreenCTM()): Point => {
    if (!matrix) {
      throw Error('Canvas unavailable');
    }
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [p.x, p.y];
  };
  let sequence = 0,
    frame: CanvasFrame;
  function node(tag: string, attrs: Record<string, unknown>, parent: Element = host.svg) {
    if (parent === host.svg) {
      const key =
        attrs['data-geometry'] === undefined
          ? 'geometry:' + sequence++
          : 'handle:' + attrs['data-geometry'] + ':' + attrs['data-index'];
      return frame.element(tag, attrs, key);
    }
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      e.setAttribute(k, String(v));
    }
    parent.append(e);
    return e;
  }
  function handle(
    p: Point,
    kind: string,
    index: number,
    title: string,
    color: string,
    shape = 'circle',
  ) {
    const attrs =
      shape === 'rect'
        ? { x: p[0] - 3, y: p[1] - 3, width: 6, height: 6 }
        : { cx: p[0], cy: p[1], r: 3.5 };
    const e = node(shape, {
      ...attrs,
      fill: color,
      stroke: '#09151b',
      'stroke-width': 0.8,
      'data-geometry': kind,
      'data-index': index,
      tabindex: 0,
      role: 'button',
      'aria-label': title,
      class: 'geometry-handle',
    });
    setCaption(e.firstElementChild ?? node('title', {}, e), title);
    return e;
  }
  function label(p: Point, text: string, color: string) {
    setCaption(
      node('text', {
        x: p[0] + 5,
        y: p[1] - 5,
        fill: color,
        class: 'geometry-label',
      }),
      text,
    );
  }
  function line(a: Point, b: Point, color: string, extra: Record<string, unknown> = {}) {
    node('line', {
      x1: a[0],
      y1: a[1],
      x2: b[0],
      y2: b[1],
      stroke: color,
      'stroke-width': 1,
      'pointer-events': 'none',
      ...extra,
    });
  }
  function draw(current: CanvasFrame) {
    sequence = 0;
    frame = current;
    if (!host.get()) {
      return;
    }
    if (host.svg.dataset.tool !== mode()) {
      host.svg.dataset.tool = mode();
    }
    const p = host.get(),
      h = p.hull;
    if (input('showBounds').checked || mode() === 'engines') {
      h.engineSlots.forEach((e, i) => {
        const q = toScreen(p, e.location),
          rad = (e.angle * Math.PI) / 180,
          dir: Point = [-Math.sin(rad), -Math.cos(rad)],
          side: Point = [Math.cos(rad), -Math.sin(rad)];
        const tip: Point = [q[0] + dir[0] * e.length, q[1] + dir[1] * e.length];
        const a: Point = [q[0] + (side[0] * e.width) / 2, q[1] + (side[1] * e.width) / 2],
          b: Point = [q[0] - (side[0] * e.width) / 2, q[1] - (side[1] * e.width) / 2];
        const col = selection?.kind === 'engine' && selection.index === i ? '#fff3bc' : '#ffad70';
        line(a, b, col, { 'stroke-width': 2 });
        line(q, tip, col);
        line(tip, [tip[0] - dir[0] * 6 + side[0] * 3, tip[1] - dir[1] * 6 + side[1] * 3], col);
        line(tip, [tip[0] - dir[0] * 6 - side[0] * 3, tip[1] - dir[1] * 6 - side[1] * 3], col);
        if (mode() === 'engines') {
          const chosen = selection?.kind === 'engine' && selection.index === i;
          if (chosen || selection?.kind !== 'engine') {
            label(q, chosen ? `E${i + 1} · ${round(e.width)}w · ${round(e.angle)}°` : `E${i + 1}`, col);
          }
        }
        if (mode() === 'engines') {
          handle(q, 'engine', i, `Engine ${i + 1}: drag position`, col, 'rect');
          if (selection?.kind === 'engine' && selection.index === i) {
            handle(tip, 'engineDirection', i, 'Drag exhaust direction and length', '#ffd574');
            handle(
              [a[0] + side[0] * 8, a[1] + side[1] * 8],
              'engineWidth',
              i,
              'Drag engine width',
              '#ffc895',
            );
          }
        }
      });
    }
    if (
      mode() === 'bounds' &&
      selection?.kind === 'collision' &&
      !input('showShield').checked &&
      scanFor(p)?.outsideShield
    ) {
      const q = toScreen(p, h.shieldCenter);
      node('circle', {
        cx: q[0],
        cy: q[1],
        r: h.shieldRadius,
        fill: 'none',
        stroke: '#73cafa',
        'stroke-width': 1,
        'pointer-events': 'none',
      });
    }
    if (input('showShield').checked || mode() === 'shield') {
      const q = toScreen(p, h.shieldCenter),
        r = h.shieldRadius;
      node('circle', {
        cx: q[0],
        cy: q[1],
        r,
        fill: 'none',
        stroke: '#73cafa',
        'stroke-width': 1,
        'stroke-dasharray': '5 3',
        'pointer-events': 'none',
      });
      line([q[0] - 5, q[1]], [q[0] + 5, q[1]], '#73cafa');
      line([q[0], q[1] - 5], [q[0], q[1] + 5], '#73cafa');
      const d = p.defense;
      const preview = shieldPanel.preview.paint(p, q, r, node, mode() === 'shield');
      label(
        q,
        (preview ? preview.target.type + ' ' + preview.target.arc + '°' : 'Radius guide') +
          ' · r ' +
          round(r),
        '#73cafa',
      );
      if (mode() === 'shield') {
        if (d && !preview?.showing) {
          const bearing = d.type === 'OMNI' ? shieldPanel.direction() : 0;
          for (const side of d.arc === 360 ? [1] : [-1, 1]) {
            const a = ((bearing + (side * d.arc) / 2) * Math.PI) / 180;
            const dist = r < 20 ? r + 9 : r - 9;
            handle(
              [q[0] + Math.sin(a) * dist, q[1] - Math.cos(a) * dist],
              'coverage',
              side,
              'Drag to change shield coverage',
              '#ffce7b',
            );
          }
        }
        handle(q, 'shield', 0, 'Drag shield center', '#73cafa', 'rect');
        handle([q[0] + r, q[1]], 'radius', 0, 'Drag shield radius', '#b5eaff');
      }
    }
    if (input('showBounds').checked || mode() === 'bounds') {
      const points: Point[] = [];
      for (let i = 0; i < h.bounds.length; i += 2) {
        points.push(toScreen(p, [h.bounds[i], h.bounds[i + 1]]));
      }
      node('polygon', {
        points: points.map((q) => q.join(',')).join(' '),
        fill: 'none',
        stroke: '#b0e699',
        'stroke-width': 1,
        'pointer-events': 'none',
      });
      if (mode() === 'bounds') {
        points.forEach((q, i) => {
          handle(
            q,
            'vertex',
            i,
            `Bounds vertex ${i + 1}: drag; right-click for options`,
            selection?.kind === 'vertex' && selection.index === i ? '#ffffff' : '#b0e699',
          );
          label(q, `B${i + 1}`, '#b0e699');
        });
        const center = toScreen(p, [0, 0]);
        node('circle', {
          cx: center[0],
          cy: center[1],
          r: h.collisionRadius,
          fill: 'none',
          stroke: '#dc98e8',
          'stroke-width': 0.6,
          'stroke-dasharray': '2 4',
          'pointer-events': 'none',
        });
        handle(
          [center[0] + h.collisionRadius, center[1]],
          'collision',
          0,
          'Drag collision scan radius',
          '#dc98e8',
        );
        label(
          input('showShield').checked ? [center[0], center[1] + 13] : center,
          `Scan radius ${round(h.collisionRadius)}`,
          '#dc98e8',
        );
      }
    }
  }
  // A structural edit can reuse an index. Only recover a pick recorded on the exact destination snapshot.
  const picks = new WeakMap<Project, Selection>();
  function rememberPick() {
    if (selection) {
      picks.set(host.historyKey(), selection);
    } else {
      picks.delete(host.historyKey());
    }
  }
  function perform(change: (p: Project) => void, structural?: string, replace?: Project) {
    const prior = selection;
    try {
      host.gestures.finish();
      if (structural) {
        rememberPick();
      }
      host.set(edit(host.get(), change));
      host.commit(structural, replace);
      if (structural) {
        rememberPick();
      }
      return true;
    } catch (e) {
      selection = prior;
      host.status(`Edit rejected: ${e}`);
      host.render();
      return false;
    }
  }
  const shieldPanel = defensePanel(host.get, perform, host.draw);
  let fieldKey = '';
  function render() {
    if (!host.get()) {
      return;
    }
    if (snap.value === 'edge') {
      refreshEdge();
    }
    setHidden($('geometryInspector'), mode() === 'weapons');
    setHidden($('weaponInspector'), mode() !== 'weapons');
    setCaption(
      $('geometrySelection'),
      selection
        ? selection.kind === 'engine'
          ? `Engine ${selection.index + 1}`
          : selection.kind === 'vertex'
            ? `Bounds vertex ${selection.index + 1}`
            : ''
        : '',
    );
    shieldPanel.render(mode() === 'shield', host.document());
    renderContext(host.get(), mode(), selection);
    const fields = $('geometryFields');
    const key = JSON.stringify(selection);
    if (key !== fieldKey) {
      fields.replaceChildren();
      fieldKey = key;
    }
    actions.refresh();
    if (!selection) {
      return;
    }
    const s = selection,
      h = host.get().hull;
    const field: {
      (title: string, value: number, update: (ship: Project, nextValue: number) => void): void;
      (
        title: string,
        value: string,
        update: (ship: Project, nextValue: string) => void,
        numeric: false,
      ): void;
    } = (
      title: string,
      ...binding:
        | [number, (ship: Project, value: number) => void]
        | [string, (ship: Project, value: string) => void, false]
    ) => {
      const [value] = binding;
      const numeric = binding.length === 2;
      const existing = fields.querySelector<HTMLInputElement>('input[data-field="' + title + '"]');
      if (existing) {
        if (existing.value !== String(value)) {
          existing.value = String(value);
        }
        if (existing === document.activeElement) {
          explainField(title);
        }
        return;
      }
      const l = document.createElement('label');
      l.textContent = title;
      const i = document.createElement('input');
      i.type = numeric ? 'number' : 'text';
      i.step = /(?:forward|port)$/i.test(title) ? '0.05' : '0.1';
      i.value = String(value);
      i.dataset.field = title;
      i.addEventListener('focus', () => explainField(title));
      i.setAttribute('aria-describedby', 'geometryHint');
      i.addEventListener('change', () => {
        if (binding.length === 3) {
          perform((ship) => binding[1](ship, i.value));
          return;
        }
        const v = Number(i.value);
        if (numeric && (!i.value.trim() || !Number.isFinite(v))) {
          host.status('Use a finite number.');
          render();
          return;
        }
        perform((ship) => binding[1](ship, v));
      });
      l.append(i);
      fields.append(l);
    };
    if (s.kind === 'engine') {
      const e = h.engineSlots[s.index];
      if (!e) {
        selection = null;
        return;
      }
      field('Forward', e.location[0], (p, v) => (p.hull.engineSlots[s.index].location[0] = v));
      field('Port', e.location[1], (p, v) => (p.hull.engineSlots[s.index].location[1] = v));
      for (const [engineField, title] of [
        ['angle', 'Exhaust direction °'],
        ['width', 'Engine width'],
        ['length', 'Exhaust length'],
        ['contrailSize', 'Contrail size'],
      ] as const) {
        field(title, e[engineField] ?? 0, (p, v) => (p.hull.engineSlots[s.index][engineField] = v));
      }
      field(
        'Engine style',
        e.style ?? 'HIGH_TECH',
        (p, v) => {
          if (!/^[A-Za-z0-9_]+$/.test(v)) {
            throw Error('Use an engine style ID.');
          }
          p.hull.engineSlots[s.index].style = v;
        },
        false,
      );
    } else if (s.kind === 'shield' || s.kind === 'radius') {
      field('Shield forward', h.shieldCenter[0], (p, v) => (p.hull.shieldCenter[0] = v));
      field('Shield port', h.shieldCenter[1], (p, v) => (p.hull.shieldCenter[1] = v));
      field('Shield radius', h.shieldRadius, (p, v) => (p.hull.shieldRadius = v));
    } else if (s.kind === 'vertex') {
      field('Vertex forward', h.bounds[s.index * 2], (p, v) => (p.hull.bounds[s.index * 2] = v));
      field('Vertex port', h.bounds[s.index * 2 + 1], (p, v) => (p.hull.bounds[s.index * 2 + 1] = v));
    } else {
      field('Collision scan radius', h.collisionRadius, (p, v) => (p.hull.collisionRadius = v));
    }
  }
  $('scanFit').onclick = () => {
    host.gestures.finish();
    const before = host.get(),
      scan = scanFor(before);
    if (!scan?.warning) {
      return;
    }
    perform((p) => {
      fitScan(p);
    });
    if (host.get() !== before && host.get().hull.collisionRadius === scan.recommendation) {
      host.status('Collision scan radius fitted. Undo restores the previous radius.');
      // Keep Ctrl+Z routed to project history after the Fit button disappears.
      $('scanCaption').focus({ preventScroll: true });
    }
  };
  function getSelection(target: Element): Selection | null {
    const e = target.closest('[data-geometry]');
    if (!e) {
      return null;
    }
    const kind = e.getAttribute('data-geometry')!,
      index = Number(e.getAttribute('data-index'));
    if (kind === 'coverage') {
      return { kind: 'shield' };
    }
    if (kind.startsWith('engine')) {
      return { kind: 'engine', index };
    }
    if (kind === 'vertex') {
      return { kind, index };
    }
    return { kind: kind as 'shield' | 'radius' | 'collision' };
  }
  host.svg.addEventListener(
    'pointerdown',
    (event) => {
      if (mode() === 'weapons') {
        return;
      }
      event.stopImmediatePropagation();
      menu.hidden = true;
      if (event.button !== 0) {
        return;
      }
      host.gestures.cancel();
      host.invalidate();
      if (actions.armed()) {
        actions.place(toGame(host.get(), screenPoint(event)).map(round) as Point);
        return;
      }
      const target = inputTarget(event),
        s = getSelection(target);
      selection = s;
      render();
      if (!s) {
        host.draw();
        return;
      }
      const specific = target.closest('[data-geometry]')!.getAttribute('data-geometry')!;
      drag = {
        selection: s,
        partner: s.kind === 'vertex' && pair.checked ? pairIndex(host.get().hull.bounds, s.index) : -1,
        edges:
          cache?.image === host.get().image &&
          cache.key ===
            JSON.stringify([host.get().hull.width, host.get().hull.height, host.get().hull.center])
            ? cache.points
            : [],
        before: copyProject(host.get()),
        start: screenPoint(event),
        moved: false,
      };
      host.svg.dataset.dragKind = specific;
      host.gestures.begin(event.pointerId, end);
      host.draw();
    },
    true,
  );
  host.svg.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || !host.gestures.owns(event.pointerId)) {
        return;
      }
      event.stopImmediatePropagation();
      const matrix = host.svg.getScreenCTM(),
        q = screenPoint(event, matrix),
        s = drag.selection,
        before = drag.before;
      if (Math.hypot(q[0] - drag.start[0], q[1] - drag.start[1]) < 0.1) {
        if (drag.moved) {
          host.set(before);
          drag.moved = false;
          if (host.svg.dataset.dragKind === 'coverage' && before.defense) {
            input('shieldArc').value = String(before.defense.arc);
          }
          host.preview();
        }
        return;
      }
      drag.moved = true;
      // Gesture owns the draft. Derive each change from the immutable opening state.
      const p = (drag.draft ??= copyProject(before)),
        h = p.hull,
        kind = host.svg.dataset.dragKind;
      if (s.kind === 'engine') {
        const e = h.engineSlots[s.index],
          origin = toScreen(p, e.location),
          dx = q[0] - origin[0],
          dy = q[1] - origin[1];
        if (kind === 'engineDirection') {
          e.angle = round((Math.atan2(-dx, -dy) * 180) / Math.PI);
          e.length = round(Math.max(0.1, Math.hypot(dx, dy)));
        } else if (kind === 'engineWidth') {
          const rad = (e.angle * Math.PI) / 180;
          e.width = round(Math.max(0.1, 2 * (Math.abs(dx * Math.cos(rad) - dy * Math.sin(rad)) - 8)));
        } else {
          const start = toScreen(before, before.hull.engineSlots[s.index].location);
          const [forward, port] = toGame(p, [
            start[0] + q[0] - drag.start[0],
            start[1] + q[1] - drag.start[1],
          ]);
          e.location = [round(forward), round(port)];
        }
      } else if (s.kind === 'vertex') {
        const start = toScreen(before, [
            before.hull.bounds[s.index * 2],
            before.hull.bounds[s.index * 2 + 1],
          ]),
          v = toGame(p, [start[0] + q[0] - drag.start[0], start[1] + q[1] - drag.start[1]]).map(round);
        const result = event.altKey ? v : adjust(v as Point, snap.value, drag.edges, matrix?.a ?? 1);
        h.bounds.splice(s.index * 2, 2, ...result);
        if (drag.partner >= 0) {
          const i = drag.partner * 2;
          h.bounds.splice(
            i,
            2,
            ...(event.altKey ? before.hull.bounds.slice(i, i + 2) : [result[0], -result[1]]),
          );
        }
      } else if (kind === 'coverage' && p.defense) {
        const [cx, cy] = toScreen(p, h.shieldCenter);
        const deg = (Math.atan2(q[0] - cx, cy - q[1]) * 180) / Math.PI;
        const base = p.defense.type === 'OMNI' ? shieldPanel.direction() : 0;
        p.defense.arc = Math.max(1, Math.round(2 * Math.abs(((deg - base + 540) % 360) - 180)));
        input('shieldArc').value = String(p.defense.arc);
      } else if (s.kind === 'shield') {
        const start = toScreen(before, before.hull.shieldCenter);
        h.shieldCenter = toGame(p, [
          start[0] + q[0] - drag.start[0],
          start[1] + q[1] - drag.start[1],
        ]).map(round) as Point;
      } else {
        const c = toScreen(p, s.kind === 'radius' ? h.shieldCenter : [0, 0]);
        h[s.kind === 'radius' ? 'shieldRadius' : 'collisionRadius'] = round(
          Math.hypot(q[0] - c[0], q[1] - c[1]),
        );
      }
      host.set(p);
      host.preview();
    },
    true,
  );
  function end(cancel: boolean) {
    if (!drag) {
      return;
    }
    const saved = drag;
    drag = null;
    delete host.svg.dataset.dragKind;
    const errors = validate(host.get()).errors;
    if (cancel || errors.length) {
      host.set(saved.before);
      host.render();
      if (errors.length && !cancel) {
        host.status(`Edit rejected: ${errors.join(' ')}`);
      }
    } else if (saved.moved) {
      host.commit();
    } else {
      host.render();
    }
  }
  host.svg.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    host.gestures.cancel();
    const p = host.get(),
      q = toGame(p, screenPoint(event)).map(round) as Point;
    actions.cancel();
    const slot = inputTarget(event).closest('[data-slot]')?.getAttribute('data-slot');
    if (mode() === 'weapons' && slot) {
      host.selectMount(slot);
    }
    selection = getSelection(inputTarget(event));
    render();
    host.draw();
    menu.replaceChildren();
    function action(title: string, fn: () => void) {
      const b = document.createElement('button');
      b.type = 'button';
      b.role = 'menuitem';
      b.textContent = title;
      b.setAttribute('aria-label', title);
      b.onclick = () => {
        menu.hidden = true;
        fn();
        if (document.activeElement === b || document.activeElement === document.body) {
          host.svg.focus({ preventScroll: true });
        }
      };
      menu.append(b);
    }
    const heading = document.createElement('div');
    heading.className = 'menu-heading';
    heading.textContent = 'Active tool';
    menu.append(heading);
    for (const [value, title] of tools) {
      action(title, () => {
        host.chooseTool(value);
        host.status(`${title} selected. Use Edit tools or right-click the canvas.`);
      });
      const button = menu.lastElementChild as HTMLButtonElement;
      button.classList.add('tool-choice');
      button.dataset.tool = value;
      if (mode() === value) {
        button.setAttribute('aria-current', 'true');
      }
    }
    const separator = document.createElement('div');
    separator.role = 'separator';
    separator.className = 'menu-separator';
    menu.append(separator);
    for (const cmd of actions.all()) {
      if (cmd.sideOnly || (cmd.subject === 'mount' && !slot)) {
        continue;
      }
      const title =
        cmd.id === 'rectangle' && p.hull.bounds.length
          ? 'Replace outline with sprite rectangle…'
          : (cmd.here ?? cmd.name);
      action(title, () => actions.run(cmd, q));
    }
    menu.hidden = false;
    menu.style.left = '0px';
    menu.style.top = '0px';
    const r = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(0, Math.min(event.clientX, innerWidth - r.width - 8))}px`;
    menu.style.top = `${Math.max(0, Math.min(event.clientY, innerHeight - r.height - 8))}px`;
    menu.querySelector('button')?.focus();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target as Node)) {
      menu.hidden = true;
    }
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      menu.hidden = true;
      input(document.body.dataset.layout === 'focus' ? 'focusTool' : 'editTool').focus();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const buttons = Array.from(menu.querySelectorAll('button')),
        i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
    }
  });
  input('editTool').addEventListener('change', () => {
    host.gestures.cancel();
    actions.cancel();
    selection = null;
    menu.hidden = true;
    host.render();
  });
  host.svg.addEventListener('keydown', (e) => {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) {
      return;
    }
    const targetElement = e.target as Element;
    const slot = targetElement.closest('[data-slot]')?.getAttribute('data-slot');
    if (slot) {
      e.preventDefault();
      actions.cancel();
      host.chooseTool('weapons');
      host.selectMount(slot);
      host.reveal();
      input('slotId').focus();
      return;
    }
    const s = getSelection(targetElement);
    if (!s) {
      return;
    }
    e.preventDefault();
    const prop: Record<string, string> = {
      coverage: 'Shield coverage',
      radius: 'Shield radius',
      engineWidth: 'Engine width',
      engineDirection: 'Exhaust direction °',
    };
    actions.select(s, prop[targetElement.getAttribute('data-geometry') ?? '']);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
      if (actions.armed()) {
        actions.cancel();
        host.status('Placement canceled.');
        if (
          document.activeElement === document.body ||
          $('pointPanel').contains(document.activeElement)
        ) {
          host.svg.focus();
        }
      }
      menu.hidden = true;
    }
  });
  $('exportPackage').addEventListener('click', () => {
    void (async () => {
      host.gestures.finish();
      const snapshot = copyProject(host.get()),
        errors = validate(snapshot).errors;
      if (errors.length) {
        throw Error(errors.join('\n'));
      }
      if (!window.desktop?.exportPackage) {
        throw Error('Open the desktop app to export a design package.');
      }
      const metadata = await choosePackageMetadata(snapshot.hull.hullName, false, snapshot.hull.hullId);
      if (!metadata) {
        host.status('Package export canceled.');
        return;
      }
      const result = await window.desktop.exportPackage(snapshot, await previewPNG(snapshot), metadata);
      host.status(result ? `Design package exported: ${result}` : 'Package export canceled.');
    })().catch((e) => host.status(`Package export failed: ${e}`));
  });
  return {
    draw,
    render,
    perform,
    resume: (saved: Selection | null) => {
      selection = saved;
    },
    pick: () => selection,
    pickMarker: (s: Selection | null) => {
      selection = s;
      host.render();
    },
    engine: (index: number) => {
      selection = { kind: 'engine', index };
      render();
      host.draw();
    },
    scan: () => {
      selection = { kind: 'collision' };
      render();
      host.draw();
    },
    route: actions.route,
    cancel: actions.cancel,
    place: actions.place,
    armed: actions.armed,
    reset: (history = false, changed?: string) => {
      actions.cancel();
      const h = host.get().hull;
      selection = history
        ? survivingSelection(selection, h.engineSlots.length, h.bounds.length / 2, changed)
        : null;
      if (history && !selection && changed) {
        const saved = picks.get(host.historyKey());
        if (
          saved?.kind === changed &&
          ((changed === 'engine' && mode() === 'engines') ||
            (changed === 'vertex' && mode() === 'bounds'))
        ) {
          selection = survivingSelection(saved ?? null, h.engineSlots.length, h.bounds.length / 2);
        }
      }
      drag = null;
      menu.hidden = true;
    },
  };
}

import { prepareHit } from './hit-area';
import { Overlays, write, mountGeometry } from './svg-patch';
import { paintBadge } from './badge-renderer';
import { installLabels } from './labels';
import { BadgeLayout } from './badge-layout';
import { MarkerIndex } from './spatial';
import { installGroup, toggleClick, type GroupHost } from './group-ui';
import { keyOf, translateGroup, movable } from './group-move';
import { ArrowHold } from './arrow-hold';
import { delta, nudge, stacks, type Pick } from './marker-math';
import type { Project, Point } from './core';
type Host = GroupHost & { step: () => number; busy: () => boolean };
type Mark = { node: Element; pick: Pick; name: string; x: number; y: number };
function identify(node: Element): Mark | null {
  const mount = mountGeometry.get(node);
  if (mount) {
    return { name: mount.id, pick: { kind: 'mount', id: mount.id }, node, x: mount.x, y: mount.y };
  }
  const id = node.getAttribute('data-slot');
  const shape = id !== null ? node.firstElementChild! : node;
  const x =
    Number(shape.getAttribute('cx') ?? shape.getAttribute('x')) +
    Number(shape.getAttribute('width')) / 2;
  const y =
    Number(shape.getAttribute('cy') ?? shape.getAttribute('y')) +
    Number(shape.getAttribute('height')) / 2;
  const index = Number(node.getAttribute('data-index')),
    kind = node.getAttribute('data-geometry');
  if (id !== null) {
    return { name: id, pick: { kind: 'mount', id }, node, x, y };
  }
  if (kind === 'engine' || kind === 'vertex') {
    return {
      name: (kind === 'engine' ? 'Engine ' : 'Vertex ') + (index + 1),
      pick: { kind, index },
      node,
      x,
      y,
    };
  }
  if (kind === 'shield' || kind === 'radius' || kind === 'collision') {
    return {
      name:
        kind === 'shield'
          ? 'Shield center'
          : kind === 'radius'
            ? 'Shield radius'
            : 'Collision scan radius',
      pick: { kind },
      node,
      x,
      y,
    };
  }
  return null;
}
function same(a: Pick, b: Pick | null) {
  if (a.kind !== b?.kind) {
    return false;
  }
  if ('index' in a) {
    return 'index' in b && a.index === b.index;
  }
  if ('id' in a) {
    return 'id' in b && a.id === b.id;
  }
  return true;
}
export function installPrecision(host: Host, viewport: import('./viewport').Viewport) {
  const { svg } = host;
  let resolve: ((e: MouseEvent) => void) | undefined;
  const resolvePress = (e: MouseEvent) => {
    if (!host.busy() && !host.armed() && svg.contains(e.target as Node)) {
      resolve?.(e);
    }
  };
  svg.parentElement!.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button === 0) {
        resolvePress(e);
      }
    },
    true,
  );
  svg.addEventListener(
    'contextmenu',
    (e) => {
      if (e.button === 2) {
        resolvePress(e);
      }
    },
    true,
  );
  const multi = installGroup(host);
  const hold = new ArrowHold<Project>();
  window.addEventListener('keyup', (e) => hold.release(e.key), true);
  window.addEventListener(
    'keydown',
    (e) => {
      if (!e.repeat && e.key !== 'Shift') {
        hold.stop();
      }
    },
    true,
  );
  window.addEventListener('blur', hold.stop);
  window.addEventListener('pointerdown', hold.stop, true);
  document.addEventListener('visibilitychange', hold.stop);
  document.addEventListener('beforetoggle', hold.stop, true);
  document.addEventListener(
    'focusin',
    (e) => {
      if (e.target !== svg) {
        hold.stop();
      }
    },
    true,
  );
  document.getElementById('editTool')!.addEventListener('change', hold.stop);
  const placement = new BadgeLayout();
  const arrange = installLabels(svg, viewport);
  const overlay = new Overlays(svg);
  let hidden = new Set<Element>();
  // Two recent scales only. Each index rechecks all current coordinates on reuse.
  const scales = new Map<number, MarkerIndex>();
  const picker = document.createElement('div');
  picker.id = 'markerPicker';
  picker.popover = 'auto';
  picker.role = 'group';
  picker.setAttribute('aria-label', 'Overlapping markers');
  document.body.append(picker);
  const focus = () => svg.focus({ preventScroll: true });
  const units = (n: number) => n + (n === 1 ? ' unit' : ' units');
  const returnToCanvas = () => {
    focus();
    const pick = host.current();
    host.status(
      multi.members.length
        ? 'Use arrow keys to move the ' + multi.members.length + ' selected objects.'
        : !pick
          ? 'Select an object on the canvas, then use the arrow keys to move it.'
          : pick.kind === 'radius' || pick.kind === 'collision'
            ? 'Edit the radius in the inspector. Select a position to move it.'
            : 'Arrow keys move the selected object by ' + units(host.step()) + ' per press.',
    );
  };
  function releasePicker() {
    if (picker.matches(':popover-open')) {
      return;
    }
    picker.onkeydown = null;
    if (picker.firstChild) {
      picker.replaceChildren();
    }
  }
  picker.addEventListener('toggle', releasePicker);
  const close = () => {
    if (picker.matches(':popover-open')) {
      picker.hidePopover();
    }
    releasePicker();
  };
  function open(badge: SVGElement, group: Mark[]) {
    close();
    const title = document.createElement('strong');
    title.textContent = 'Overlapping markers';
    picker.replaceChildren(title);
    const buttons = group.map((m) => {
      const button = document.createElement('button');
      button.textContent = m.name;
      button.setAttribute('aria-pressed', String(multi.has(m.pick) || same(m.pick, host.current())));
      button.onclick = (e) => {
        close();
        if (!m.node.isConnected) {
          return;
        }
        if (toggleClick(e) && movable(m.pick) && !host.armed()) {
          multi.toggle(m.pick);
          return;
        }
        multi.reset();
        host.choose(m.pick);
        focus();
        host.status(
          m.name +
            ('radius' === m.pick.kind || m.pick.kind === 'collision'
              ? ' selected. Edit in the inspector.'
              : ' selected. Arrow keys move it.'),
        );
      };
      button.onkeydown = (e) => {
        if (e.shiftKey && e.key === ' ' && movable(m.pick) && !host.armed()) {
          e.preventDefault();
          close();
          if (m.node.isConnected) {
            multi.toggle(m.pick);
          }
        }
      };
      picker.append(button);
      return button;
    });
    const note = document.createElement('small');
    note.textContent = '↑ ↓ Choose    Enter Select    Esc Close';
    picker.append(note);
    picker.onkeydown = (e) => {
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        badge.focus();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        buttons[(i + buttons.length + (e.key === 'ArrowDown' ? 1 : -1)) % buttons.length].focus();
      }
    };
    picker.showPopover();
    const r = badge.getBoundingClientRect();
    picker.style.left = Math.max(6, Math.min(innerWidth - picker.offsetWidth - 6, r.right + 8)) + 'px';
    picker.style.top = Math.max(6, Math.min(innerHeight - picker.offsetHeight - 6, r.top - 12)) + 'px';
    (buttons.find((b) => b.getAttribute('aria-pressed') === 'true') ?? buttons[0]).focus();
  }
  // Keep native pointer drags intact. Only the offset count opens the picker.
  svg.parentElement!.addEventListener(
    'pointerdown',
    (e) => {
      if ((e.target as Element).closest('[data-stack]')) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  svg.addEventListener('pointerup', (e) => {
    if (e.button === 0 && !picker.matches(':popover-open')) {
      focus();
    }
  });
  svg.addEventListener('keydown', (e) => {
    if (
      e.defaultPrevented ||
      e.isComposing ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      host.busy() ||
      host.armed() ||
      document.querySelector('dialog[open],:popover-open')
    ) {
      return;
    }
    const d = delta(e.key, host.step() * (e.shiftKey ? 10 : 1));
    const node = e.target as Element;
    if (!d || node.closest('[data-stack]')) {
      return;
    }
    const target = node.closest('[data-slot],[data-geometry]');
    const mark = target && identify(target);
    if (target && !mark) {
      return;
    }
    e.preventDefault();
    const group = multi.members;
    if (group.length && (!mark || multi.has(mark.pick))) {
      focus();
      const amount = hold.move(
        e.key,
        e.repeat,
        JSON.stringify([group, host.step()]),
        Math.abs(d[0] || d[1]),
        host.tip,
        (replace) => host.edit((p) => translateGroup(p, group, d), replace),
      );
      if (amount !== undefined) {
        host.status(
          'Moved ' +
            group.length +
            ' objects ' +
            e.key.slice(5).toLowerCase() +
            ' · ' +
            units(amount) +
            ' · Ctrl+Z to undo',
        );
      }
      return;
    }
    const pick = mark?.pick ?? host.current();
    if (!pick || pick.kind === 'collision' || pick.kind === 'radius') {
      host.status('Select a position to move. Edit radii in the inspector.');
      return;
    }
    if (mark && !same(pick, host.current())) {
      if (e.repeat) {
        return;
      }
      host.choose(pick);
    }
    focus();
    const paired = (document.getElementById('pair') as HTMLInputElement).checked;
    const amount = hold.move(
      e.key,
      e.repeat,
      JSON.stringify([pick, paired, host.step()]),
      Math.abs(d[0] || d[1]),
      host.tip,
      (replace) => host.edit((p) => nudge(p, pick, d, paired), replace),
    );
    if (amount !== undefined) {
      host.status(
        'Moved ' +
          e.key.slice(5).toLowerCase() +
          ' · ' +
          units(amount) +
          ' · ' +
          (e.repeat ? 'Ctrl+Z undoes the whole move' : 'Ctrl+Z to undo'),
      );
    }
  });
  function draw() {
    close();
    const scale = viewport.read()?.scale;
    resolve = undefined;
    host.gestures.lab?.frame(undefined);
    if (!scale) {
      return;
    }
    if (svg.dataset.tool !== 'weapons') {
      for (const el of svg.querySelectorAll('[data-slot][aria-pressed]')) {
        el.removeAttribute('aria-pressed');
      }
    }
    const marks = Array.from(
      svg.querySelectorAll(svg.dataset.tool === 'weapons' ? '[data-slot]' : '[data-geometry]'),
    )
      .map(identify)
      .filter((m): m is Mark => !!m);
    multi.sync(marks);
    const pick = host.current();
    const { take, finish } = overlay.begin();
    const grouped = new Set<Element>();
    for (const m of marks) {
      const selected = multi.has(m.pick) || same(m.pick, pick);
      write(m.node, 'aria-pressed', selected);
      if (selected) {
        take('ring:' + JSON.stringify(m.pick), 'circle', {
          cx: m.x,
          cy: m.y,
          r: 11 / scale,
          class: 'pickRing',
          'pointer-events': 'none',
        });
      }
    }
    const points = marks.map((m) => [m.x * scale, m.y * scale] as Point);
    const positions = new Map<string, Element[]>();
    for (const label of svg.querySelectorAll('.geometry-label')) {
      const xy = label.getAttribute('x') + ',' + label.getAttribute('y');
      if (!positions.has(xy)) {
        positions.set(xy, []);
      }
      positions.get(xy)!.push(label);
    }
    const neighbors = scales.get(scale) ?? new MarkerIndex(stacks);
    scales.delete(scale);
    scales.set(scale, neighbors);
    if (scales.size > 2) {
      scales.delete(scales.keys().next().value!);
    }
    const groups = neighbors.update(points);
    host.gestures.lab?.frame({ points, index: neighbors, scale, marks });
    resolve = (e) => {
      prepareHit(svg, e, neighbors, points, marks, scale);
      host.gestures.lab?.resolved(e);
    };
    const box = svg.viewBox.baseVal;
    const offsets = placement.begin(points, neighbors, groups.length, box, scale);
    for (const ids of groups) {
      const group = ids.map((i) => marks[i]);
      const seen = new Set<string>();
      const unique = group.filter(({ pick: marker }) => {
        const key = keyOf(marker);
        if (seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });
      if (unique.length < 2) {
        continue;
      }
      const visible = group.filter(
        (m) => m.x >= box.x && m.y >= box.y && m.x <= box.x + box.width && m.y <= box.y + box.height,
      );
      const first = visible.find((m) => same(m.pick, pick)) ?? visible[0] ?? group[0];
      for (const m of group) {
        if (m.pick.kind === 'mount') {
          // The marker renderer appends its optional caption last.
          const t = m.node.lastElementChild;
          if (t?.localName === 'text') {
            grouped.add(t);
          }
        } else {
          for (const label of positions.get(m.x + 5 + ',' + (m.y - 5)) ?? []) {
            grouped.add(label);
          }
        }
      }
      const x = first.x * scale,
        y = first.y * scale;
      const [dx, dy] = offsets.next(x, y);
      const badge = take('badge:' + JSON.stringify(unique.map((m) => m.pick)), 'g', {
        'data-stack': unique.length,
        role: 'button',
        tabindex: 0,
        'aria-label': 'Choose from ' + unique.length + ' overlapping markers',
        transform: 'translate(' + first.x + ' ' + first.y + ') scale(' + 1 / scale + ')',
      });
      paintBadge(
        badge,
        dx,
        dy,
        unique.length,
        'Choose marker · ' + unique.map((m) => m.name).join(', '),
      );
      badge.onclick = () => open(badge, unique);
      badge.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          open(badge, unique);
        }
      };
    }
    finish();
    for (const t of hidden) {
      if (!grouped.has(t) && t.isConnected) {
        t.removeAttribute('display');
      }
    }
    for (const t of grouped) {
      write(t, 'display', 'none');
    }
    hidden = grouped;
    arrange();
  }
  function rescale() {
    const focused = document.activeElement;
    const restore = focused?.hasAttribute('data-stack') && svg.contains(focused);

    draw();
    if (restore && !focused?.isConnected) {
      focus();
    }
  }
  return {
    draw,
    rescale,
    returnToCanvas,
    stop: hold.stop,
    resetGroup: multi.reset,
    resumeGroup: multi.resume,
    group: () => multi.members,
  };
}

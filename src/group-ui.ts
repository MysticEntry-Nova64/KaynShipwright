import { write } from './svg-patch';
import { setCaption } from './canvas-frame';
import { inputTarget } from './hit-area';
import type { Point, Project } from './core';
import type { Pick } from './marker-math';
import type { GestureController } from './gesture';
import { combine, keyOf, movable, translateGroup } from './group-move';

export function toggleClick(e: MouseEvent) {
  return e.button === 0 && e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey;
}
type Marker = { node: Element; pick: Pick; name: string; x: number; y: number };
export type GroupHost = {
  svg: SVGSVGElement;
  gestures: GestureController;
  tip: () => Project;
  current: () => Pick | null;
  choose: (p: Pick) => void;
  clearPick: () => void;
  status: (s: string) => void;
  armed: () => boolean;
  edit: (fn: (p: Project) => void, replace?: Project) => boolean;
  preview: (fn?: (p: Project) => void) => void;
};
export function installGroup(host: GroupHost) {
  const { svg, gestures } = host;
  const panel = document.getElementById('groupInspector')!;
  const title = document.getElementById('groupTitle')!;
  const names = document.getElementById('groupNames')!;
  const mode = () => svg.dataset.tool;
  let members: Pick[] = [],
    markers: Marker[] = [];
  const ids = new Set<string>();
  const has = (p: Pick) => ids.has(keyOf(p));
  const selected = () => {
    const p = host.current();
    return members.length ? members : p && movable(p) ? [p] : [];
  };
  function reset() {
    if (members.length) {
      const opt = document.querySelector<HTMLOptionElement>('#toolObject option:disabled');
      if (opt?.dataset.original) {
        opt.textContent = opt.dataset.original;
        delete opt.dataset.original;
      }
      for (const row of document.querySelectorAll('[data-grouped]')) {
        row.removeAttribute('data-grouped');
        write(row, 'aria-pressed', row.classList.contains('active'));
      }
    }
    members = [];
    ids.clear();
    panel.hidden = true;
    svg.removeAttribute('data-multiple');
  }
  function set(next: Pick[]) {
    reset();
    if (next.length === 1) {
      host.choose(next[0]);
    } else {
      members = next;
      for (const p of next) {
        ids.add(keyOf(p));
      }
      host.clearPick();
    }
    svg.focus({ preventScroll: true });
    host.status(
      next.length > 1
        ? title.textContent + ' · Drag a selected marker or use the arrow keys.'
        : next.length
          ? 'One object selected.'
          : 'Selection cleared.',
    );
  }
  function toggle(p: Pick) {
    set(combine(selected(), [p], true));
  }
  function sync(all: Marker[]) {
    markers = all.filter((m) => movable(m.pick));
    if (!members.length) {
      return;
    }
    const byId = new Map(markers.map((m) => [keyOf(m.pick), m.name]));
    if (host.current() || host.armed() || members.some((p) => !byId.has(keyOf(p)))) {
      reset();
      return;
    }
    const label =
      members[0].kind === 'mount' ? 'mounts' : members[0].kind === 'engine' ? 'engines' : 'vertices';
    if (members[0].kind === 'mount') {
      for (const row of document.querySelectorAll<HTMLElement>('[data-mount-id]')) {
        const chosen = has({ kind: 'mount', id: row.dataset.mountId! });
        row.toggleAttribute('data-grouped', chosen);
        write(row, 'aria-pressed', chosen);
      }
    } else {
      const opt = document.querySelector<HTMLOptionElement>('#toolObject option:disabled');
      if (opt) {
        opt.dataset.original ??= opt.textContent ?? '';
        setCaption(opt, members.length + ' selected');
      }
    }
    setCaption(title, members.length + ' ' + label + ' selected');
    const text = members.map((s) => byId.get(keyOf(s))).join('  ·  ');
    setCaption(names, text);
    if (panel.hidden) {
      panel.hidden = false;
    }
    if (!svg.hasAttribute('data-multiple')) {
      svg.setAttribute('data-multiple', '');
    }
  }
  document.getElementById('groupClear')!.onclick = () => set([]);
  document.getElementById('groupReturn')!.onclick = () => svg.focus({ preventScroll: true });
  document.getElementById('editTool')!.addEventListener('change', reset, true);
  svg.parentElement!.addEventListener('contextmenu', reset, true);
  const under = (node: Element) => markers.find((m) => m.node.contains(node))?.pick;
  const allowed = () => ['engines', 'weapons', 'bounds'].includes(mode() ?? '') && !host.armed();

  function start(e: PointerEvent, pick?: Pick) {
    const matrix = svg.getScreenCTM()?.inverse();
    if (!matrix) {
      return;
    }
    const dragStart = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix);
    const tip = host.tip(),
      initial = selected(),
      snapshot = markers;
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('class', 'selectionBox');
    let moved = false,
      delta: Point = [0, 0],
      next = initial,
      lastCount = -1;
    const label = mode() === 'engines' ? 'engines' : mode() === 'weapons' ? 'mounts' : 'vertices';
    function move(ev: PointerEvent) {
      if (!gestures.owns(ev.pointerId)) {
        return;
      }
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3) {
        return;
      }
      moved = true;
      const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(matrix);
      if (pick) {
        delta = [Number((dragStart.y - pt.y).toFixed(1)), Number((dragStart.x - pt.x).toFixed(1))];
        host.preview((p) => translateGroup(p, initial, delta));
      } else {
        const x = Math.min(pt.x, dragStart.x),
          y = Math.min(pt.y, dragStart.y);
        const w = Math.abs(pt.x - dragStart.x),
          h = Math.abs(pt.y - dragStart.y);
        for (const [k, v] of Object.entries({ x, y, width: w, height: h })) {
          rect.setAttribute(k, String(v));
        }
        svg.append(rect);
        next = combine(
          initial,
          snapshot
            .filter((m) => m.x >= x && m.y >= y && m.x <= x + w && m.y <= y + h)
            .map((m) => m.pick),
        );
        if (next.length !== lastCount) {
          lastCount = next.length;
          host.status(
            'Release to select ' +
              (lastCount === 1 ? '1 object' : lastCount + ' ' + label) +
              ' · Esc cancels',
          );
        }
      }
    }

    svg.addEventListener('pointermove', move);
    gestures.begin(e.pointerId, (canceled) => {
      svg.removeEventListener('pointermove', move);
      rect.remove();
      if (canceled || tip !== host.tip()) {
        host.preview();
        host.status(pick ? 'Move canceled.' : 'Box selection canceled.');
        return;
      }
      if (!moved) {
        if (pick) {
          set([pick]);
        }
        return;
      }
      if (!pick) {
        set(next);
        return;
      }
      if (!delta.some(Boolean)) {
        host.preview();
        return;
      }
      if (host.edit((p) => translateGroup(p, initial, delta))) {
        host.status('Moved ' + initial.length + ' objects together · Ctrl+Z to undo');
      }
    });
  }
  svg.parentElement!.addEventListener(
    'pointerdown',
    (e) => {
      const node = inputTarget(e);
      if (!svg.contains(node) || node.closest('[data-stack]') || !allowed() || gestures.busy) {
        return;
      }
      if (e.button !== 0) {
        return;
      }
      const p = under(node);
      const box =
        e.shiftKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        !node.closest('[data-geometry],[data-slot],[data-handle]');
      if ((p && toggleClick(e)) || box) {
        e.preventDefault();
        e.stopPropagation();
        if (p) {
          toggle(p);
        } else {
          start(e);
        }
      } else if (p && has(p)) {
        e.preventDefault();
        e.stopPropagation();
        start(e, p);
      } else if (members.length) {
        reset();
        host.status('Group cleared.');
      } else if (!p && !e.shiftKey && host.current()) {
        host.status('Select a marker · Ctrl-click to select several');
      }
    },
    true,
  );
  // The shared gesture controller handles Escape first. Keep the selection on drag cancellation.
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        e.key === 'Escape' &&
        members.length &&
        !e.defaultPrevented &&
        !document.querySelector('dialog[open],:popover-open') &&
        (svg.contains(e.target as Node) || panel.contains(e.target as Node))
      ) {
        e.preventDefault();
        set([]);
      }
      if (!allowed() || !svg.contains(e.target as Node) || gestures.busy || e.repeat) {
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter') && e.shiftKey) {
        const p = under(e.target as Element);
        if (p) {
          e.preventDefault();
          e.stopPropagation();
          if (!e.repeat) {
            toggle(p);
          }
        }
      }
    },
    true,
  );
  function resume(saved: Pick[]) {
    if (saved.length < 2) {
      return;
    }
    members = saved;
    for (const p of members) {
      ids.add(keyOf(p));
    }
  }
  return {
    sync,
    reset,
    has,
    toggle,
    resume,
    get members() {
      return members;
    },
  };
}

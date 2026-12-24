import { setCaption } from './canvas-frame.ts';
import { setHidden } from './control-state.ts';
import type { Action, Tool } from './action-map';

import type { Project, Point } from './core';
import { type Selection, addEngine, copyEngine, insertVertex, rectangleBounds } from './geometry';
import { outlineForProject } from './auto-outline';
import { available, type Command } from './tool-catalog';

type Host = {
  clearGroup: () => void;
  get: () => Project;
  revision: () => number;
  document: () => object;
  status: (text: string) => void;
  mount: () => string;
  selectMount: (id: string) => void;
  placeMount: (q: Point, emitter?: boolean | 'dish') => void;
  reveal: () => void;
  revealTools: () => void;
  render: () => void;
  selection: () => Selection | null;
  select: (s: Selection | null) => void;
  edit: (fn: (p: Project) => void, structural?: string) => boolean;
};
export function installToolActions(host: Host) {
  const get = (id: string) => document.getElementById(id)!;
  const field = (id: string) => get(id) as HTMLInputElement;
  const list = get('toolObject') as HTMLSelectElement;
  const mode = () => field('editTool').value as Tool;
  const focus = (node: HTMLElement) => {
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'nearest' });
  };
  const all = () => {
    const h = host.get().hull;
    return available(mode(), host.selection(), !!host.mount(), !!h.bounds.length, h.shieldRadius > 0);
  };
  let pending: Command | undefined;
  const actionNode = (id: string) =>
    document.querySelector<HTMLButtonElement>('#toolActions [data-cmd="' + id + '"]');
  function prompt() {
    const mount = pending?.id === 'placeMount';
    setCaption(
      get('mode'),
      pending
        ? (mount ? 'CLICK TO PLACE' : pending.label.replace('+ ', '')) + ' · Esc'
        : 'SELECT & MOVE',
    );
    get('mode').toggleAttribute('data-pending', !!pending);
    get('add').classList.toggle('active', mount);
    get('add').setAttribute('aria-pressed', String(mount));
    setHidden(get('pointPanel'), !pending);
    setCaption(get('pointName'), pending?.name ?? '');
    setCaption(
      get('pointPanel').querySelector('p')!,
      pending?.id === 'addDish'
        ? 'Place one Lidar dish or enter coordinates. Mirror it for a pair.'
        : pending?.id === 'addEmitter'
          ? 'Choose one system point on the canvas or enter its coordinates. Mirror it after placement.'
          : 'Click the canvas or enter coordinates from the hull center.',
    );
    for (const b of document.querySelectorAll<HTMLButtonElement>('#toolActions [aria-pressed]')) {
      b.setAttribute('aria-pressed', String(b.dataset.cmd === pending?.id));
    }
  }
  const instruction = 'Choose a canvas point or enter coordinates. Escape cancels.';
  function cancel() {
    if (pending && get('status').textContent === instruction) {
      host.status('Placement ended.');
    }
    pending = undefined;
    prompt();
  }
  document.addEventListener(
    'beforetoggle',
    (e) => {
      if (pending && e.target instanceof HTMLDialogElement && !e.target.open) {
        cancel();
      }
    },
    true,
  );
  function arm(cmd: Command) {
    if (pending === cmd) {
      cancel();
      return;
    }
    host.clearGroup();
    pending = cmd;
    field('pointF').value = field('pointP').value = '0';
    host.revealTools();
    if (mode() === 'weapons' && cmd.id === 'placeMount') {
      (get('placementControls') as HTMLDetailsElement).open = true;
    }
    prompt();
    get('pointPanel').scrollIntoView({ block: 'nearest' });
    host.status(instruction);
  }
  function select(s: Selection, property?: string) {
    cancel();
    host.select(s);
    host.render();
    host.reveal();
    if (property?.startsWith('Shield ')) {
      const box = get('defensePanel');
      const dest = Array.from(box.querySelectorAll<HTMLElement>('[data-field]')).find(
        (el) => el.dataset.field === property,
      );
      if (dest) {
        focus(dest.closest('[hidden]') ? get('shieldType') : dest);
        return;
      }
    }
    const inputs = [...document.querySelectorAll<HTMLInputElement>('#geometryFields input')];
    const target = inputs.find((n) => n.dataset.field === property) ?? inputs[0];
    if (target) {
      focus(target);
    }
  }
  async function trace() {
    const owner = host.document(),
      revision = host.revision(),
      p = host.get();
    if (
      p.hull.bounds.length &&
      !confirm('Replace the current outline with one traced from the artwork? You can undo this.')
    ) {
      return;
    }
    host.status('Tracing artwork…');
    try {
      const result = await outlineForProject(p);
      if (
        owner !== host.document() ||
        revision !== host.revision() ||
        mode() !== 'bounds' ||
        host.get() !== p
      ) {
        host.status('Design changed. Outline was not replaced.');
        return;
      }
      if (
        host.edit((next) => {
          next.hull.bounds = result.bounds;
          next.omittedArrays = next.omittedArrays?.filter((k) => k !== 'bounds');
          host.select(null);
        }, 'vertex')
      ) {
        host.status(
          'Generated ' +
            result.result.method +
            ' outline · ' +
            result.bounds.length / 2 +
            ' points. ' +
            (result.result.reason ?? 'Undo restores the previous outline.'),
        );
      }
    } catch (error) {
      host.status('Could not trace artwork. ' + error);
    }
  }
  function run(cmd: Command, q?: Point) {
    if (!all().includes(cmd)) {
      return;
    }
    if (cmd.point && !q) {
      arm(cmd);
      return;
    }
    cancel();
    const id = cmd.id,
      s = host.selection(),
      h = host.get().hull;
    if (id === 'addDish') {
      host.placeMount(q!, 'dish');
      return;
    }
    if (id === 'placeMount' || id === 'addEmitter') {
      host.placeMount(q!, id === 'addEmitter');
      return;
    }
    if (id === 'copyMount' || id === 'removeMount') {
      get(id === 'copyMount' ? 'mirror' : 'delete').click();
      return;
    }
    if (id === 'scanRadius') {
      return select({ kind: 'collision' });
    }
    if (id === 'editRadius') {
      return select({ kind: 'radius' }, 'Shield radius');
    }
    if (id === 'traceOutline') {
      void trace();
      return;
    }
    if (
      id === 'rectangle' &&
      h.bounds.length &&
      !confirm('Replace the collision outline with a rectangle? You can undo this.')
    ) {
      return;
    }
    if (
      id === 'clearOutline' &&
      !confirm('Remove the outline? Collision scan radius remains. You can undo this.')
    ) {
      return;
    }
    host.edit(
      (p) => {
        const a = p.hull;
        if (cmd.tool === 'engines') {
          if (id === 'addEngine') {
            addEngine(p, q!);
          } else if (s?.kind === 'engine') {
            if (id === 'deleteEngine') {
              a.engineSlots.splice(s.index, 1);
              host.select(null);
              return;
            }
            copyEngine(p, s.index, id === 'mirrorEngine');
          }
          host.select({ kind: 'engine', index: a.engineSlots.length - 1 });
          p.omittedArrays = p.omittedArrays?.filter((k) => k !== 'engineSlots');
        } else if (cmd.tool === 'shield') {
          if (id === 'moveShield') {
            a.shieldCenter = q!;
            host.select({ kind: 'shield' });
          } else {
            if (id === 'disableShield') {
              delete p.defense;
            }
            a.shieldRadius = id === 'disableShield' ? 0 : Math.max(a.width, a.height) / 2;
            host.select({ kind: 'radius' });
          }
        } else {
          if (id === 'insertVertex') {
            host.select({ kind: 'vertex', index: insertVertex(p, q!) });
          } else {
            if (id === 'deleteVertex' && s?.kind === 'vertex') {
              a.bounds.splice(s.index * 2, 2);
            }
            if (id === 'rectangle') {
              rectangleBounds(p);
            }
            if (id === 'clearOutline') {
              a.bounds = [];
            }
            host.select(null);
          }
          p.omittedArrays = p.omittedArrays?.filter((k) => k !== 'bounds');
        }
      },
      cmd.tool === 'bounds' ? 'vertex' : cmd.tool === 'engines' ? 'engine' : undefined,
    );
  }
  function place(q: Point) {
    if (!pending) {
      return false;
    }
    const cmd = pending;
    if (cmd.id === 'placeMount') {
      host.placeMount(q);
    } else {
      run(cmd, q);
    }
    return true;
  }
  get('pointCancel').onclick = () => {
    cancel();
    focus(get('editTool'));
  };
  get('pointApply').onclick = () => {
    const q: Point = [field('pointF').valueAsNumber, field('pointP').valueAsNumber];
    if (!q.every(Number.isFinite)) {
      host.status('Enter two finite coordinates.');
      return;
    }
    place(q);
    if (!pending) {
      focus(list.hidden || get('objectLabel').hidden ? get('editTool') : list);
    }
  };
  get('pointPanel').onkeydown = (e) => {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      get('pointApply').click();
    }
  };
  get('add').onclick = () => {
    const cmd = all().find((a) => a.id === 'placeMount');
    if (cmd) {
      arm(cmd);
    }
  };
  list.onchange = () => {
    const value = list.value;
    if (!value) {
      return;
    }
    if (mode() === 'shield') {
      select(
        { kind: value === 'radius' ? 'radius' : 'shield' },
        value === 'radius' ? 'Shield radius' : 'Shield forward',
      );
    } else if (value === 'collision') {
      select({ kind: 'collision' });
    } else {
      select({ kind: mode() === 'engines' ? 'engine' : 'vertex', index: Number(value) });
    }
  };
  let signature = '',
    options = '';
  function refresh() {
    const h = host.get().hull,
      t = mode(),
      s = host.selection();
    if (pending && pending.tool !== t) {
      cancel();
    }
    setHidden(get('placementControls'), t !== 'weapons');
    for (const id of ['outlineSnap', 'pair']) {
      setHidden(get(id).closest('label')!, t !== 'bounds');
    }
    setHidden(get('snapNote'), t !== 'bounds');
    setHidden(get('objectLabel'), t === 'weapons' || (t === 'engines' && !h.engineSlots.length));
    setCaption(
      get('objectTitle'),
      t === 'engines'
        ? 'Engines · ' + h.engineSlots.length
        : t === 'bounds'
          ? 'Outline · ' + h.bounds.length / 2 + ' points'
          : 'Shield geometry',
    );
    const next = t + ':' + h.engineSlots.length + ':' + h.bounds.length;
    if (next !== options) {
      options = next;
      const items = [
        new Option(
          t === 'engines' ? 'Select engine…' : t === 'bounds' ? 'Select point…' : 'Select property…',
          '',
        ),
      ];
      if (t === 'engines') {
        h.engineSlots.forEach((_, i) => items.push(new Option('Engine ' + (i + 1), String(i))));
      }
      if (t === 'bounds') {
        items.push(new Option('Collision scan radius', 'collision'));
        for (let i = 0; i < h.bounds.length / 2; i++) {
          items.push(new Option('B' + (i + 1) + ' · Vertex ' + (i + 1), String(i)));
        }
      }
      if (t === 'shield') {
        items.push(new Option('Shield center', 'shield'), new Option('Shield radius', 'radius'));
      }
      items[0].disabled = true;
      list.replaceChildren(...items);
    }
    list.value = s && 'index' in s ? String(s.index) : (s?.kind ?? '');
    const cmds = all().filter((a) => a.id !== 'placeMount');
    const sig = cmds.map((c) => c.id).join('/');
    if (signature !== sig) {
      signature = sig;
      get('toolActions').replaceChildren(
        ...cmds.map((cmd) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.dataset.cmd = cmd.id;
          b.textContent = cmd.label;
          b.title = cmd.name;
          if (cmd.point) {
            b.setAttribute('aria-pressed', 'false');
          }
          b.onclick = () => {
            run(cmd);
            if (!b.isConnected && document.activeElement === document.body) {
              focus(get('editTool'));
            }
          };
          return b;
        }),
      );
    }
    const empty =
      t === 'engines' && !h.engineSlots.length
        ? 'No engines yet. Choose Add engine.'
        : t === 'shield' && !h.shieldRadius
          ? 'No shield circle. Enable it or enter a radius.'
          : t === 'bounds' && !h.bounds.length
            ? 'No outline yet. Trace the artwork or create a rectangle.'
            : '';
    setCaption(get('toolHelp'), empty ? empty.split('.')[0] : '');
    if (empty && !s) {
      get('geometryHint').textContent = empty;
    }
    prompt();
  }
  function route(a: Action) {
    const h = host.get().hull,
      s = host.selection();
    if (a.field) {
      if (mode() === 'weapons') {
        if (!host.mount() && h.weaponSlots.length) {
          host.selectMount(h.weaponSlots[0].id);
        }
        if (host.mount()) {
          host.reveal();
          focus(get(a.field));
          return;
        }
      } else if (mode() === 'shield') {
        return select({ kind: 'shield' }, a.field);
      } else if (mode() === 'engines' && h.engineSlots.length) {
        return select(s?.kind === 'engine' ? s : { kind: 'engine', index: 0 }, a.field);
      } else if (mode() === 'bounds' && h.bounds.length) {
        return select(s?.kind === 'vertex' ? s : { kind: 'vertex', index: 0 }, a.field);
      }
    }
    const cmd = all().find((c) => c.id === a.command);
    if (cmd?.id === 'scanRadius' || cmd?.id === 'editRadius') {
      return run(cmd);
    }
    host.revealTools();
    if (cmd?.point) {
      run(cmd);
      focus(field('pointF'));
      return;
    }
    const target = cmd && actionNode(cmd.id);
    if (target) {
      focus(target);
      return;
    }
    const fallback =
      mode() === 'weapons'
        ? (get('mountList').querySelector('button') ?? get('placementControls').querySelector('summary'))
        : get('objectLabel').hidden
          ? actionNode('addEngine')
          : list;
    host.status('Choose an object or create one first. Only available actions are shown.');
    focus(fallback ?? get('editTool'));
  }
  return { refresh, run, route, place, cancel, all, select, armed: () => pending };
}

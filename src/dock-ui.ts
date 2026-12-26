import { Occupancy, place, leader } from './label-layout';
import { clone, toScreen, toGame, validate, type Project, type Point } from './core';
import { addDock, docks, moveDockPoint, capacity } from './docks';
import { wingControls } from './wing-ui.ts';
type State = { p: Project; b: number; k: number };
export function installDocks(read: () => Project, apply: (p: Project) => void) {
  return () => {
    const box = document.createElement('dialog');
    box.id = 'dockEditor';
    box.setAttribute('aria-labelledby', 'dockTitle');
    box.innerHTML = `<header><div><small id="dk-name"></small><h2 id="dockTitle">Docks · launch bays</h2></div>
 <button id="dk-undo">Undo</button><button id="dk-redo">Redo</button></header>
 <div class="deck"><div class="deckMap"><canvas width="600" height="540" aria-label="Launch bay map. Use the point selector and coordinates to edit with the keyboard."></canvas>
 <div><span>◇ Bay center</span><span>● Port</span><output id="dk-mode"></output></div></div>
 <aside><h3>Flight deck</h3><div class="pair"><label>Wing capacity<select id="dk-count"></select></label><label>Built-in slots<select id="dk-fixed"></select></label></div>
 <div id="dk-slots"></div><p id="dk-wing-note"></p>
 <h3>Physical bays</h3>
 <label>Bay<select id="dk-bay"></select></label><div class="pair"><button id="dk-add">Add bay</button><button id="dk-remove">Delete bay</button></div>
 <label>Point<select id="dk-point"></select></label>
 <div class="pair"><label>Forward<input type="number" step="any" id="dk-f"></label><label>Port side<input type="number" step="any" id="dk-l"></label></div>
 <div class="pair"><button id="dk-port">Add port</button><button id="dk-delete">Delete port</button></div>
 <p>Drag a diamond to move the entire bay. Drag a dot to move one port.</p></aside></div>
 <footer><span role="status" id="dk-note"></span><button id="dk-cancel">Cancel</button><button class="primary" id="dk-apply">Apply</button></footer>`;
    document.body.append(box);
    const el = (id: string) => box.querySelector<HTMLInputElement>('#dk-' + id)!;
    const select = (id: string) => box.querySelector<HTMLSelectElement>('#dk-' + id)!;
    const canvas = box.querySelector('canvas')!,
      c = canvas.getContext('2d')!,
      img = new Image();
    let state: State,
      mode = '',
      drag: { before: State; start: Point; id: number } | undefined;
    let back: State[] = [],
      ahead: State[] = [];
    const bay = () => docks(state.p)[state.b];
    for (let i = 0; i <= 6; i++) {
      select('count').add(new Option(String(i), String(i)));
    }
    const scale = () => Math.min(520 / state.p.hull.width, 470 / state.p.hull.height);
    function screen(a: Point): Point {
      const [x, y] = toScreen(state.p, a),
        s = scale(),
        h = state.p.hull;
      return [300 + s * (x - h.width / 2), 270 + s * (y - h.height / 2)];
    }
    function position(e: PointerEvent): Point {
      const r = canvas.getBoundingClientRect(),
        h = state.p.hull,
        s = scale();
      return toGame(state.p, [
        h.width / 2 + (((e.clientX - r.left) * 600) / r.width - 300) / s,
        h.height / 2 + (((e.clientY - r.top) * 540) / r.height - 270) / s,
      ]);
    }
    const rounded = (a: Point) => a.map((n) => Math.round(n * 100) / 100) as Point;
    function draw() {
      if (!box.open) {
        return;
      }
      const p = state.p,
        h = p.hull,
        s = scale();
      c.clearRect(0, 0, 600, 540);
      c.strokeStyle = '#1b2c3b';
      c.lineWidth = 1;
      for (let x = 0; x <= 600; x += 30) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, 540);
        c.moveTo(0, x);
        c.lineTo(600, x);
        c.stroke();
      }
      if (img.complete && img.naturalWidth) {
        c.drawImage(img, 300 - (s * h.width) / 2, 270 - (s * h.height) / 2, s * h.width, s * h.height);
      }
      c.font = 'bold 14px Segoe UI';
      const used = new Occupancy();
      const labels: {
        x: number;
        y: number;
        r: number;
        text: string;
        color: string;
        selected: boolean;
        opacity: number;
      }[] = [];
      docks(p).forEach((b, i) => {
        const a = b.locations,
          [x, y] = screen([a[0], a[1]]);
        c.globalAlpha = state.b === i ? 1 : 0.6;
        for (let j = 2; j < a.length; j += 2) {
          const [u, v] = screen([a[j], a[j + 1]]);
          c.beginPath();
          c.strokeStyle = '#ffc674';
          c.setLineDash([4, 4]);
          c.moveTo(x, y);
          c.lineTo(u, v);
          c.stroke();
          c.setLineDash([]);
        }
        for (let j = 0; j < a.length; j += 2) {
          const [u, v] = screen([a[j], a[j + 1]]),
            color = j ? '#ffd080' : '#83f0e2';
          c.save();
          c.translate(u, v);
          if (i === state.b && j === state.k) {
            c.strokeStyle = 'white';
            c.lineWidth = 2;
            c.beginPath();
            c.arc(0, 0, 13, 0, Math.PI * 2);
            c.stroke();
          }
          c.fillStyle = color;
          c.strokeStyle = '#071425';
          c.lineWidth = 2;
          c.beginPath();
          if (j) {
            c.arc(0, 0, 7, 0, Math.PI * 2);
          } else {
            c.moveTo(0, -10);
            c.lineTo(10, 0);
            c.lineTo(0, 10);
            c.lineTo(-10, 0);
            c.closePath();
          }
          c.fill();
          c.stroke();
          const label = j ? 'P' + j / 2 : 'B' + (i + 1);
          const selected = i === state.b && j === state.k,
            r = selected ? 14 : 11;
          used.add({ x: u - r, y: v - r, w: 2 * r, h: 2 * r });
          labels.push({ x: u, y: v, r, text: label, color, selected, opacity: c.globalAlpha });
          c.restore();
        }
        c.globalAlpha = 1;
      });
      for (const a of labels.sort(
        (firstLabel, secondLabel) => Number(secondLabel.selected) - Number(firstLabel.selected),
      )) {
        const b = place(a, c.measureText(a.text).width + 8, 22, { x: 4, y: 4, w: 592, h: 532 }, used);
        const line = leader(a, b, used);
        c.save();
        c.globalAlpha = a.opacity;
        if (line) {
          c.beginPath();
          c.moveTo(line[0], line[1]);
          c.lineTo(line[2], line[3]);
          c.strokeStyle = a.color;
          c.lineWidth = 1;
          c.stroke();
        }
        c.strokeStyle = '#071425';
        c.fillStyle = a.color;
        c.lineWidth = 4;
        c.strokeText(a.text, b.x + 4, b.y + 16);
        c.fillText(a.text, b.x + 4, b.y + 16);
        c.restore();
        used.add(b);
      }
    }
    function sync() {
      const p = state.p,
        b = bay(),
        list = docks(p);
      select('bay').replaceChildren(
        ...list.map((v, i) => new Option('B' + (i + 1) + ' · ' + v.id, String(i))),
      );
      select('bay').selectedIndex = state.b;
      select('point').replaceChildren(
        ...Array.from(
          { length: (b?.locations.length ?? 0) / 2 },
          (_, i) => new Option(i ? 'Port ' + i : 'Bay center', String(i * 2)),
        ),
      );
      select('point').value = String(state.k);
      syncWings();
      el('f').value = b ? String(b.locations[state.k]) : '';
      el('l').value = b ? String(b.locations[state.k + 1]) : '';
      for (const id of ['f', 'l', 'point', 'bay', 'remove', 'port']) {
        el(id).disabled = !b;
      }
      el('delete').disabled = !b || !state.k;
      el('undo').disabled = !back.length;
      el('redo').disabled = !ahead.length;
      el('mode').textContent = mode ? 'Click to place ' + mode : '';
      for (const id of ['add', 'port']) {
        el(id).setAttribute('aria-pressed', String(mode === (id === 'add' ? 'bay' : 'port')));
      }
      const problem = validate(p).errors[0];
      el('note').textContent =
        problem ||
        (capacity(p) && !list.length
          ? 'No physical bay. Add one before standalone export.'
          : list.length && !capacity(p)
            ? 'Geometry only · set wing capacity to fly.'
            : 'Apply updates this project. Save to keep the changes.');
      el('apply').disabled = !!problem || !!mode;
      draw();
    }
    function remember(before: State) {
      back.push(before);
      if (back.length > 60) {
        back.shift();
      }
      ahead = [];
      mode = '';
      sync();
    }
    function change(f: () => void) {
      const before = clone(state);
      f();
      remember(before);
    }
    function undo(redo = false) {
      if (drag) {
        return;
      }
      mode = '';
      const prev = (redo ? ahead : back).pop();
      if (prev) {
        (redo ? back : ahead).push(state);
        state = prev;
      }
      sync();
    }
    el('undo').onclick = () => undo();
    el('redo').onclick = () => undo(true);
    const syncWings = wingControls(box, () => state.p, change);
    select('bay').onchange = () => {
      state.b = select('bay').selectedIndex;
      state.k = 0;
      mode = '';
      sync();
    };
    select('point').onchange = () => {
      state.k = Number(select('point').value);
      mode = '';
      sync();
    };
    for (const id of ['f', 'l']) {
      el(id).onchange = () => {
        const a: Point = [el('f').valueAsNumber, el('l').valueAsNumber];
        if (a.every(Number.isFinite)) {
          change(() => moveDockPoint(bay(), state.k / 2, a));
        } else {
          sync();
        }
      };
    }
    el('remove').onclick = () =>
      change(() => {
        const b = bay();
        state.p.hull.weaponSlots = state.p.hull.weaponSlots.filter((x) => x !== b);
        state.b = state.k = 0;
      });
    el('delete').onclick = () =>
      change(() => {
        bay().locations.splice(state.k, 2);
        state.k = 0;
      });
    for (const id of ['add', 'port']) {
      el(id).onclick = () => {
        const next = id === 'add' ? 'bay' : 'port';
        mode = mode === next ? '' : next;
        sync();
      };
    }
    canvas.onpointerdown = (e) => {
      if (e.button || drag) {
        return;
      }
      const a = position(e);
      if (mode) {
        change(() => {
          if (mode === 'bay') {
            addDock(state.p, rounded(a));
            state.b = docks(state.p).length - 1;
            state.k = 0;
          } else {
            const b = bay();
            state.k = b.locations.length;
            b.locations.push(...rounded(a));
          }
        });
        return;
      }
      let best = (16 * 600) / canvas.getBoundingClientRect().width;
      let hit = false;
      docks(state.p).forEach((b, i) => {
        for (let k = 0; k < b.locations.length; k += 2) {
          const dist = scale() * Math.hypot(a[0] - b.locations[k], a[1] - b.locations[k + 1]);
          if (dist < best) {
            best = dist;
            hit = true;
            state.b = i;
            state.k = k;
          }
        }
      });
      if (hit) {
        drag = { before: clone(state), start: a, id: e.pointerId };
        canvas.setPointerCapture(e.pointerId);
        sync();
      }
    };
    canvas.onpointermove = (e) => {
      if (!drag || drag.id !== e.pointerId) {
        return;
      }
      const a = position(e),
        b = docks(drag.before.p)[state.b].locations;
      moveDockPoint(
        bay(),
        state.k / 2,
        rounded([b[state.k] + a[0] - drag.start[0], b[state.k + 1] + a[1] - drag.start[1]]),
      );
      draw();
    };
    canvas.onpointerup = (e) => {
      if (!drag || drag.id !== e.pointerId) {
        return;
      }
      const prev = drag.before;
      drag = undefined;
      if (JSON.stringify(bay().locations) !== JSON.stringify(docks(prev.p)[state.b].locations)) {
        remember(prev);
      }
    };
    const cancel = () => {
      if (drag) {
        state = drag.before;
      }
      drag = undefined;
      mode = '';
      sync();
    };
    canvas.onpointercancel = cancel;
    box.oncancel = (e) => {
      if (mode || drag) {
        e.preventDefault();
        cancel();
      }
    };
    box.onkeydown = (e) => {
      if (
        e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement) &&
        ['z', 'y'].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        undo(e.shiftKey || e.key.toLowerCase() === 'y');
      }
    };
    el('cancel').onclick = () => box.close();
    el('apply').onclick = () => {
      if (read() !== original || drag) {
        el('note').textContent = 'The active design changed. Reopen Docks.';
        return;
      }
      box.close();
      if (JSON.stringify(state.p) !== JSON.stringify(original)) {
        apply(state.p);
      }
    };
    img.onload = draw;
    const original = read();
    box.querySelector('aside')!.scrollTop = 0;
    state = { p: clone(original), b: 0, k: 0 };
    mode = '';
    drag = undefined;
    back = [];
    ahead = [];
    el('name').textContent = original.hull.hullName;
    img.src = original.image;
    box.onclose = () => {
      img.onload = img.onerror = null;
      box.remove();
    };
    box.showModal();
    sync();
    el('count').focus();
  };
}

import { setCaption } from './canvas-frame.ts';
import { setHidden } from './control-state.ts';
import { takeSelectedFile } from './file-selection.ts';
import { axisProbe } from './axis-probe';
import { releaseSurface, sizeSurface, retainImages } from './surfaces';
import { installPrecision } from './precision-controls';
import type { Project } from './core';
import {
  geometry,
  recover,
  type Doc,
  type Stack,
  type Layer,
  type Picture,
  fresh,
  maxBytes,
  pngSize,
} from './reference-model';
import { extent, turn, radians, degrees, contains } from './transforms';

export function installOverlay(
  docs: Doc[],
  active: () => number,
  redraw: () => void,
  persist: () => void,
) {
  let stacks = new Map<string, Stack>();
  const owner = () => docs[active()];
  const picture = (p: Layer): Picture | undefined =>
    p.png ?? docs.find((d) => d.id === p.source)?.project;
  function stack() {
    const id = owner().id;
    if (!stacks.has(id)) {
      stacks.set(id, { shown: true, layers: [] });
    }
    const s = stacks.get(id)!;
    if (s.layers.some((p) => !picture(p))) {
      s.layers = s.layers.filter((p) => picture(p));
    }
    return s;
  }
  function save() {
    return docs.flatMap((d) => {
      const s = stacks.get(d.id);
      return s?.layers.length
        ? [
            {
              owner: d.id,
              shown: s.shown,
              layers: s.layers.filter((p) => picture(p)).map((p) => ({ ...p })),
            },
          ]
        : [];
    });
  }
  const master = document.getElementById('overlayVisible') as HTMLInputElement;
  const opener = document.getElementById('referenceShip')!;
  const dialog = document.createElement('dialog');
  dialog.id = 'referenceDialog';
  dialog.setAttribute('aria-labelledby', 'rl-title');
  dialog.innerHTML = `<header><div><small>SHIPWRIGHT</small><h2 id="rl-title">Reference layers</h2></div>
<span id="rl-base"></span><button id="rl-fit">Fit all</button><button id="rl-measure" aria-pressed="false">Measure</button><button id="rl-done">Done</button></header>
<div class="rl-main">
<div class="rl-stage"><div class="rl-view"><canvas id="rl-canvas" tabindex="0" aria-label="Reference workspace" aria-describedby="rl-hint"></canvas>
<div id="rl-readout" role="status"></div></div><div id="rl-precision"></div></div>
<section aria-label="Reference controls">
<label for="rl-source">Add from open designs</label>
<div><select id="rl-source"></select><button id="rl-add">Add</button></div>
<button id="rl-png">Add PNG…</button><input id="rl-file" type="file" accept="image/png" hidden>
<label for="rl-list">Layers · front first</label>
<select id="rl-list" size="4"></select>
<div><button id="rl-up">Forward</button><button id="rl-down">Back</button><button id="rl-remove">Remove</button></div>
<fieldset id="rl-options"><legend>Selected layer</legend>
<div><label><input id="rl-visible" type="checkbox"> Visible</label><label><input id="rl-lock" type="checkbox"> Lock position</label></div>
<label>Opacity <output id="rl-percent"></output><input id="rl-opacity" aria-label="Reference opacity in percent" type="range" min="1" max="100"></label>
<div><label>X · right<input id="rl-x" type="number" step="0.1" min="-9999" max="9999"></label>
<label>Y · up<input id="rl-y" type="number" step="0.1" min="-9999" max="9999"></label></div>
<div><label>Scale %<input id="rl-scale" type="number" step="0.1" min="1" max="1000"></label>
<label>Rotation °<input id="rl-angle" type="number" step="0.1"></label></div>
</fieldset>
<p id="rl-note" role="status"></p></section></div>
<footer id="rl-hint"></footer>`;
  document.body.append(dialog);
  const el = (id: string) => document.getElementById('rl-' + id)!;
  const field = (id: string) => el(id) as HTMLInputElement;
  const list = el('list') as HTMLSelectElement,
    source = el('source') as HTMLSelectElement;
  const canvas = el('canvas') as HTMLCanvasElement,
    c = canvas.getContext('2d')!;
  // The same stack can outlive several dialog visits. Async imports belong to one visit.
  let visit = 0;
  let s: Stack,
    i = -1,
    zoom = 1,
    measure = false;
  let start: number[] | undefined,
    end: number[] | undefined,
    cursor = [0, 0];
  let drag: { id: number; dx: number; dy: number; angle: number; rotate: boolean; p: Layer } | undefined;
  const precision = installPrecision(el('precision'), paint, (change) => {
    const p = s.layers[i];
    if (!p || p.locked || !p.visible || measure || drag) {
      return;
    }
    Object.assign(p, change);
    commit();
  });
  const images = new Map<string, HTMLImageElement>();
  const point = (x: number, y: number) => [canvas.width / 2 + x * zoom, canvas.height / 2 - y * zoom];
  const world = (e: PointerEvent) => [
    (e.offsetX - canvas.width / 2) / zoom,
    (canvas.height / 2 - e.offsetY) / zoom,
  ];
  const round = (n: number) => Math.round(n * 10) / 10;
  const limit = (n: number) => Math.max(-9999, Math.min(9999, round(n)));
  const note = (text: string) => (el('note').textContent = text);
  function changed() {
    persist();
    redraw();
  }
  master.onchange = () => {
    stack().shown = master.checked;
    changed();
  };
  function fit() {
    if (!dialog.open) {
      return;
    }
    sizeSurface(canvas);
    fitSurface();
  }
  function fitSurface() {
    const frames = [
      extent(owner().project.hull, fresh('')),
      ...s.layers.filter((p) => p.visible).map((p) => extent(picture(p)!.hull, p)),
    ];
    zoom =
      0.42 *
      Math.min(
        canvas.width / Math.max(1, ...frames.map((a) => a[0])),
        canvas.height / Math.max(1, ...frames.map((a) => a[1])),
      );
    paint();
  }
  if (new URLSearchParams(location.search).has('input')) {
    window.addEventListener('lab-mode', paint);
  }
  function paint() {
    if (!dialog.open) {
      return;
    }
    const w = canvas.width,
      h = canvas.height;
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#293946';
    c.lineWidth = 1;
    c.beginPath();
    const step = Math.max(16, zoom * 50);
    for (let x = (w / 2) % step; x < w; x += step) {
      c.moveTo(x, 0);
      c.lineTo(x, h);
    }
    for (let y = (h / 2) % step; y < h; y += step) {
      c.moveTo(0, y);
      c.lineTo(w, y);
    }
    c.stroke();
    function draw(pic: Picture, p: Layer, selected: boolean) {
      let img = images.get(pic.image);
      if (!img) {
        img = new Image();
        images.set(pic.image, img);
        img.onload = paint;
        img.onerror = () => note('Image unavailable. Remove this layer and try another PNG.');
        img.src = pic.image;
      }
      const a = pic.hull,
        [x, y] = point(p.x, p.y),
        k = zoom * p.scale;
      const left = -a.center[0] * k,
        top = (a.center[1] - a.height) * k;
      c.save();
      c.translate(x, y);
      c.rotate(radians(p));
      c.globalAlpha = p.opacity / 100;
      if (img.naturalWidth) {
        c.drawImage(img, left, top, a.width * k, a.height * k);
      }
      if (selected && !measure) {
        c.globalAlpha = 1;
        c.strokeStyle = p.locked ? '#f4c774' : '#72eddb';
        c.setLineDash([6, 4]);
        c.strokeRect(left, top, a.width * k, a.height * k);
        c.setLineDash([]);
        axisProbe(
          c,
          0,
          0,
          a.width * k,
          a.height * k,
          p.angle,
          p.locked ? 'Locked' : drag ? 'Moving' : 'Reference',
        );
        c.beginPath();
        c.moveTo(-9, 0);
        c.lineTo(9, 0);
        c.moveTo(0, -9);
        c.lineTo(0, 9);
        c.stroke();
      }
      c.restore();
    }
    draw(owner().project, { ...fresh(''), opacity: 100 }, false);
    s.layers.forEach((p, j) => {
      if (p.visible) {
        draw(picture(p)!, p, j === i);
      }
    });
    if (!measure) {
      precision.draw(c, zoom);
    }
    const out = el('readout');
    out.textContent = measure
      ? 'Choose the first point'
      : s.layers.length +
        (s.layers.length === 1 ? ' layer  ·  ' : ' layers  ·  ') +
        round(zoom * 100) +
        '% view';
    if (measure) {
      const b = end ?? cursor,
        [x, y] = point(b[0], b[1]);
      c.fillStyle = c.strokeStyle = '#ffe298';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, 5, 0, Math.PI * 2);
      c.stroke();
      if (start) {
        const [u, v] = point(start[0], start[1]),
          dx = b[0] - start[0],
          dy = b[1] - start[1];
        c.beginPath();
        c.moveTo(u, v);
        c.lineTo(x, y);
        c.stroke();
        c.fillRect(u - 4, v - 4, 8, 8);
        out.textContent =
          round(Math.hypot(dx, dy)) + ' units   ·   ΔX ' + round(dx) + '   ΔY ' + round(dy);
      }
    }
  }
  function fields() {
    const p = s.layers[i];
    for (const id of ['x', 'y', 'scale', 'angle'] as const) {
      field(id).value = p ? String(id === 'scale' ? round(100 * p.scale) : p[id]) : '';
      field(id).disabled = !!p?.locked;
    }
  }
  // Fit already paints. Choose the final view before drawing the synchronized layers.
  function sync(view: 'keep' | 'fit' = 'keep') {
    retainImages(images, new Set([owner().project.image, ...s.layers.map((p) => picture(p)!.image)]));
    const p = s.layers[i];
    el('precision').hidden = measure;
    precision.update(
      !measure && p?.visible && !p.locked ? p : undefined,
      [
        { identity: owner(), pic: owner().project, pose: { x: 0, y: 0 } },
        ...s.layers
          .filter((l) => l !== p && l.visible)
          .map((l) => ({ identity: l, pic: picture(l)!, pose: l })),
      ],
      p ? picture(p) : undefined,
    );
    list.replaceChildren(
      ...s.layers
        .map(
          (l, j) =>
            new Option(
              (l.visible ? '' : 'Hidden · ') + (l.locked ? 'Locked · ' : '') + picture(l)!.hull.hullName,
              String(j),
            ),
        )
        .reverse(),
    );
    list.value = String(i);
    field('options').disabled = !p;
    field('up').disabled = !p || i === s.layers.length - 1;
    field('down').disabled = i <= 0;
    field('remove').disabled = !p || p.locked;
    field('add').disabled = !source.value || s.layers.length >= 16;
    field('png').disabled = s.layers.length >= 16;
    field('lock').checked = !!p?.locked;
    field('visible').checked = !!p?.visible;
    field('opacity').value = String(p?.opacity ?? 48);
    el('percent').textContent = p ? p.opacity + '%' : '';
    el('measure').setAttribute('aria-pressed', String(measure));
    canvas.style.cursor = measure ? 'crosshair' : p?.locked ? 'default' : 'move';
    el('hint').textContent = measure
      ? 'Click two points to measure. Another click starts over. Keyboard: use arrows and Enter on the canvas.'
      : 'Drag a layer to move it. Ctrl + drag rotates the selected layer. Arrow keys nudge it. Hold Shift for ×10.';
    note(
      !s.layers.length
        ? 'Add an open design or a PNG to compare with this hull. References stay out of exports.'
        : !s.shown
          ? 'Editor overlay hidden. Use Reference to show it.'
          : 'Workspace only. Keep linked designs open. PNGs start at one unit per pixel.',
    );
    fields();
    if (view === 'fit') {
      fit();
    } else {
      paint();
    }
  }
  function commit(view: 'keep' | 'fit' = 'keep') {
    sync(view);
    changed();
  }
  function add(p: Layer) {
    if (s.layers.length >= 16) {
      return;
    }
    s.shown = true;
    i = s.layers.push(p) - 1;
    measure = false;
    commit('fit');
  }
  opener.onclick = () => {
    if (!owner() || dialog.open) {
      return;
    }
    visit++;
    s = stack();
    i = s.layers.length - 1;
    measure = false;
    start = end = drag = undefined;
    cursor = [0, 0];
    source.replaceChildren(
      ...docs.flatMap((d, j) =>
        d === owner() ? [] : [new Option(j + 1 + ' · ' + d.project.hull.hullName, d.id)],
      ),
    );
    if (!source.options.length) {
      source.add(new Option('No other ships', ''));
    }
    source.disabled = !source.value;
    el('base').textContent = owner().project.hull.hullName;
    dialog.showModal();
    sync('fit');
  };
  // Opening already fits synchronously. Only refit for an actual surface change.
  new ResizeObserver(() => {
    if (dialog.open && sizeSurface(canvas)) {
      fitSurface();
    }
  }).observe(canvas);
  el('done').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (dialog.open) {
      return;
    }
    drag = undefined;
    precision.update(undefined, []);
    list.replaceChildren();
    source.replaceChildren();
    releaseSurface(canvas, images);
    s = { shown: true, layers: [] };
    changed();
  };
  el('fit').onclick = fit;
  el('add').onclick = () => {
    if (source.value) {
      add(fresh(source.value));
    }
  };
  el('png').onclick = () => field('file').click();
  field('file').onchange = async () => {
    const file = takeSelectedFile(field('file')),
      importVisit = visit;
    if (!file) {
      return;
    }
    try {
      if (file.size > 6 * 1024 * 1024) {
        throw Error('Use a PNG under 6 MiB.');
      }
      const size = pngSize(new Uint8Array(await file.slice(0, 33).arrayBuffer()));
      if (!size) {
        throw Error('Use a valid PNG up to 16 megapixels and 8192 per side.');
      }
      const [width, height] = size;
      const image = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(Error('Read failed'));
        reader.readAsDataURL(new Blob([file], { type: 'image/png' }));
      });
      const img = new Image();
      img.src = image;
      await img.decode();
      if (!dialog.open || importVisit !== visit) {
        return;
      }
      const all = save().flatMap((v) => v.layers);
      if (
        all.reduce((n, p) => n + (p.png?.image.length ?? 0), image.length) > maxBytes ||
        all.reduce((n, p) => n + (p.png ? p.png.hull.width * p.png.hull.height : 0), width * height) >
          32000000
      ) {
        throw Error('Workspace PNG limit reached. Remove an image first.');
      }
      add({
        ...fresh(''),
        png: {
          image,
          hull: { width, height, center: [width / 2, height / 2], hullName: file.name.slice(0, 100) },
        },
      });
    } catch (e) {
      if (dialog.open && importVisit === visit) {
        note(String(e));
      }
    }
  };
  list.onchange = () => {
    i = Number(list.value);
    sync();
  };
  for (const [id, n] of [
    ['up', 1],
    ['down', -1],
  ] as const) {
    el(id).onclick = () => {
      const [p] = s.layers.splice(i, 1);
      i += n;
      s.layers.splice(i, 0, p);
      commit();
    };
  }
  el('remove').onclick = () => {
    if (!s.layers[i]?.locked) {
      // sync() detaches callbacks only when the last layer using this image leaves.
      s.layers.splice(i, 1);
      i = Math.min(i, s.layers.length - 1);
      commit('fit');
    }
  };
  for (const [id, key] of [
    ['lock', 'locked'],
    ['visible', 'visible'],
  ] as const) {
    field(id).onchange = () => {
      s.layers[i][key] = field(id).checked;
      commit();
    };
  }
  field('opacity').oninput = () => {
    s.layers[i].opacity = field('opacity').valueAsNumber;
    el('percent').textContent = s.layers[i].opacity + '%';
    paint();
    persist();
  };
  field('opacity').onchange = changed;
  for (const id of ['x', 'y', 'scale', 'angle'] as const) {
    field(id).onchange = () => {
      const p = s.layers[i],
        v = field(id).valueAsNumber;
      if (!p || p.locked || !Number.isFinite(v)) {
        fields();
        return;
      }
      p[id] =
        id === 'angle'
          ? degrees(v)
          : id === 'scale'
            ? Math.max(1, Math.min(1000, round(v))) / 100
            : limit(v);
      commit();
    };
  }

  el('measure').onclick = () => {
    measure = !measure;
    start = end = undefined;
    cursor = [0, 0];
    sync();
    canvas.focus();
  };
  function mark(a: number[]) {
    cursor = a;
    if (!start || end) {
      start = a;
      end = undefined;
    } else {
      end = a;
    }
    paint();
  }
  canvas.onkeydown = (e) => {
    if (measure && e.key === 'Enter') {
      mark(cursor);
      return;
    }
    const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'),
      y = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown');
    if (!x && !y) {
      return;
    }
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1,
      p = s.layers[i];
    if (measure) {
      cursor = [cursor[0] + x * step, cursor[1] + y * step];
      end = undefined;
      paint();
    } else if (p && !p.locked && p.visible) {
      p.x = limit(p.x + x * step);
      p.y = limit(p.y + y * step);
      commit();
    }
  };
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || drag) {
      return;
    }
    if (measure) {
      mark(world(e));
      return;
    }
    const hit = (p: Layer) => {
      const a = picture(p)!.hull,
        k = zoom * p.scale,
        [x, y] = point(p.x, p.y);
      return (
        p.visible &&
        contains(
          e.offsetX - x,
          e.offsetY - y,
          radians(p),
          -a.center[0] * k,
          (a.center[1] - a.height) * k,
          a.width * k,
          a.height * k,
        )
      );
    };
    if (!e.ctrlKey && (!s.layers[i] || !hit(s.layers[i]))) {
      const p = s.layers.slice().reverse().find(hit);
      if (!p) {
        return;
      }
      i = s.layers.indexOf(p);
      sync();
    }
    const p = s.layers[i];
    if (!p?.visible || p.locked) {
      return;
    }
    const [x, y] = point(p.x, p.y);
    drag = {
      id: e.pointerId,
      p,
      dx: e.offsetX - x,
      dy: e.offsetY - y,
      angle: p.angle,
      rotate: e.ctrlKey,
    };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (measure && !end) {
      cursor = world(e);
      paint();
      return;
    }
    if (!drag || drag.id !== e.pointerId || drag.p.locked) {
      return;
    }
    const { p, dx, dy, rotate, angle } = drag;
    if (rotate) {
      const [x, y] = point(p.x, p.y);
      p.angle = turn(angle, dx, dy, e.offsetX - x, e.offsetY - y) ?? p.angle;
    } else {
      const [x, y] = world(e);
      Object.assign(p, precision.move([x - dx / zoom, y + dy / zoom], zoom, e.altKey, limit));
    }
    fields();
    paint();
  };
  canvas.onlostpointercapture = () => {
    drag = undefined;
    precision.release();
    paint();
    changed();
  };
  return {
    save,
    restore: (raw: unknown) => {
      stacks = recover(
        raw,
        docs.map((d) => d.id),
      );
    },
    hide() {
      if (owner()) {
        stack().shown = false;
        changed();
      }
    },
    images(h: Project['hull']) {
      if (!owner()) {
        return [];
      }
      for (const id of stacks.keys()) {
        if (!docs.some((d) => d.id === id)) {
          stacks.delete(id);
        }
      }
      const { shown, layers } = stack();
      setHidden(document.getElementById('overlayPrefs')!, !layers.length);
      master.checked = shown;
      setCaption(
        document.getElementById('refNote')!,
        layers.length
          ? layers.length +
              (layers.length === 1 ? ' reference' : ' references') +
              ' · excluded from export'
          : 'Compare open designs or PNGs.',
      );
      return shown
        ? layers
            .filter((p) => p.visible)
            .map((p) => {
              const ref = picture(p)!;
              return {
                ...geometry(h, ref.hull, p),
                href: ref.image,
                opacity: p.opacity / 100,
                'pointer-events': 'none',
                preserveAspectRatio: 'none',
                'data-guide': 'reference',
              };
            })
        : [];
    },
  };
}

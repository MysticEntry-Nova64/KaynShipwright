import { previewDebris } from './wreck-preview';
import { sectionPath } from './section-path';
import { editable } from './loadouts';
import { effectFrames } from './effect-frames';
import { takeSelectedFile } from './file-selection.ts';
import { assemblyView } from './assembly-view';
import { assemblyGrid } from './assembly-grid';
import { shape, inspectSections } from './topology';
import { trials } from './trial-examples';
import { limits, durability } from './durability';
import { componentBudget, nextContributor } from './component-budget';
import { candidates } from './banks';
import { parentPlan } from './contribution';
import { armament } from './component-fit';
import { axisProbe } from './axis-probe';
import { releaseSurface, sizeSurface, retainImages } from './surfaces';
import { variantLabel, initial as initialVariants } from './loadouts';
import { geometrySummary } from './attachments';
import { review, refreshed } from './assembly-sync';
import { reviewSnapshot } from './assembly-review';
import { installPrecision } from './precision-controls';
import { radians, degrees, extent, contains, turn } from './transforms';
import { assertProject, parseProject, type Project } from './core';
import { resources, storagePlan, deferredFuel } from './section-cargo';
import { compareVariants } from './variant-compare';
import {
  appendSections,
  assign,
  templates,
  organize,
  complexity,
  sectionLimit,
  type Section as Part,
} from './components';
export type Design = {
  version: 1;
  name: string;
  base: Project;
  parts: Part[];
  effects: boolean;
  mission?: boolean;
};
const fromBase = (base: Project): Design => ({
  version: 1,
  name: base.hull.hullName,
  base: structuredClone(base),
  parts: [],
  effects: true,
  mission: true,
});
const html = `
<header><div><small>SHIPWRIGHT</small><h2 id="as-title">Ship assembly</h2></div>
<button id="as-source">Use active hull</button><button id="as-example">Kestrel example</button><button id="as-insert" title="Append parts from another assembly">Import sections</button><button id="as-open">Open assembly</button><button id="as-save">Save assembly</button><button id="as-close">Close</button></header>
<div class="as-work"><div class="as-stage">
<canvas id="as-canvas" aria-label="Assembled ship. Middle drag to pan. Wheel to zoom. Use the section list and position fields to adjust attachments."></canvas>
<div id="as-cargoPanel" hidden><div class="as-row"><strong>Storage preview</strong><button id="as-trip">Plan trip</button></div>
<output id="as-total" aria-live="polite"></output><div id="as-holds"></div>
<div class="as-loads"><label>Planned cargo<input type="number" id="as-load" value="0" min="0" step="1"></label>
<label>Fuel aboard<input type="number" id="as-aboard" value="0" min="0" step="1"></label></div><p id="as-risk" role="status"></p></div><div id="as-precision"></div><div class="as-bar"><span id="as-mode"></span><button id="as-fit" title="Center and fit the assembly. Wheel to zoom, middle drag to pan.">Fit</button><button id="as-undo">Undo</button><button id="as-redo">Redo</button></div></div>
<aside><label>Ship name<input maxlength="40" id="as-name"></label>
<div class="as-row"><label for="as-list">Sections</label><button id="as-add">+ Attach project</button></div>
<input id="as-search" aria-label="Filter sections" placeholder="Find section or group">
<select id="as-list" size="4"></select>
<details id="as-rays"><summary>Firing path · Assembly</summary><label>Source<select id="as-origin"></select></label><label>Detached sections<select id="as-wreck"><option value="cleared">Cleared</option><option value="wreck">Wreck at last position</option><option value="shift">Move wreck preview</option></select><div id="as-drift" hidden><label>Right · units<input type="number" id="as-dx" value="0" min="-50000" max="50000"></label><label>Forward · units<input type="number" id="as-dy" value="0" min="-50000" max="50000"></label><label>Rotation · °<input type="number" id="as-spin" value="0" min="-360" max="360"></label></div></label><label>Mount axis<select id="as-axis"></select></label><label>Distance from mount<input type="number" min="1" max="50000" value="700" id="as-distance"></label><p id="as-cross" role="status"></p><p>Design insight · If this section is destroyed, wreckage may intercept shots until it moves clear. This preview uses the section outline. Actual fragments can split and drift.</p></details>
<details id="as-library"><summary>Component library</summary>
<div class="as-row"><button id="as-templateSave" title="Save this section or its named group as an assembly copy">Save template</button></div><p>Templates include the base hull. Import sections skips the base. Named groups save together. Imported sections have no allocated shares.</p>
<details><summary>Combat properties</summary><div class="as-row"><label>Hull HP<input type="number" id="as-integrity"></label><label>Armor<input type="number" id="as-plating"></label></div><p>Hull HP limits structural damage. Armor absorbs incoming hits. These apply only to this section.</p><div class="as-row" id="as-energy"><label>Base flux<input type="number" id="as-fluxPool"></label><label>Dissipation / s<input type="number" id="as-cooling"></label></div><p id="as-armament"></p></details>
<label>Section label<input maxlength="36" id="as-label"></label>
<label>Group<input maxlength="28" placeholder="e.g. Port wing" id="as-group"></label>
<div class="as-row"><select id="as-kind" aria-label="Component template"><option value="structure">Structural</option>${Object.entries(
  templates,
)
  .map(([id, title]) => '<option value="' + id + '">' + title + '</option>')
  .join('')}</select><button id="as-apply">Apply</button></div>
<p id="as-room"></p><p>Apply replaces this section’s shares. Adjust exact values in Section capabilities. Structural clears all shares.</p>
<div id="as-team"><div class="as-row"><button id="as-turn">Rotate 90°</button><button id="as-flip">Mirror group</button></div>
<div class="as-row"><button id="as-clone">Copy group</button><button id="as-shift">Move group</button></div>
<div class="as-row"><label>Right Δ<input id="as-dx" type="number" value="10"></label><label>Forward Δ<input id="as-dy" type="number" value="0"></label></div>
<p>Rotate about the selected section. Mirror positions and headings across the centerline. Copies start without shares.</p></div></details>
<details><summary>Compatibility &amp; performance</summary>
<p id="as-complex"></p><strong>Section workload (excludes main hull)</strong>
<p id="as-budget"></p>
<details id="as-measures"><summary>Measured RC10 examples</summary>
<p>Local tests only. Compare the workload before drawing conclusions about your design.</p>
<div id="as-trials"></div></details>
<button id="as-support" type="button">Inspect parent support</button>
<button id="as-systems" type="button">Inspect weapons &amp; shields</button>
<button id="as-outlines" type="button">Find most outline points</button></details>
<fieldset id="as-edit"><legend>Position · units from hull center</legend><div class="as-row">
<label>Right (+)<input id="as-x" type="number" step="any"></label><label>Forward (+)<input id="as-y" type="number" step="any"></label></div>
<label class="as-angle">Rotation ° <input id="as-angle" type="number" step="1" title="Clockwise degrees. Ctrl + drag on the canvas to rotate."></label><div class="as-row"><button id="as-mirror">Mirror position</button><button id="as-remove">Detach</button></div>
<details id="as-inspect"><summary>Collision inspection</summary>
<p>Attached sections only. Scan circles can overlap without hulls touching. The main hull is excluded.</p>
<label class="as-check"><input id="as-scans" type="checkbox" checked> Dashed scan circles</label>
<label class="as-check"><input id="as-paths" type="checkbox"> Links to main hull</label>
<p id="as-totals" role="status"></p><button id="as-contact">Next touching section</button>
</details>
<details id="as-links"><summary>Parent support</summary>
<p>Choose how much of the main ship depends on this section. Losing a section removes its share unless a backup covers it.</p>
<div class="as-row"><label>Shield arc (deg)<input id="as-arcShare" min="0" max="359" step="1" type="number"></label><label>Dissipation (%)<input id="as-powerShare" min="0" max="100" step="1" type="number"></label></div>
<details id="as-supportOptions"><summary>Reactor, weapons &amp; backup</summary>
<div class="as-row"><label>Flux capacity (%)<input type="number" min="0" max="99" id="as-capacityShare"></label><label>Ballistic damage (%)<input type="number" min="0" max="99" id="as-gunShare"></label></div>
<label>Backup section<select id="as-backup"></select></label>
<p>A live backup covers this section's shield, cooling, capacity and ballistic shares. No extra bonus. Cargo and drive stay separate. Flux capacity affects the main ship's limit. Ballistic damage applies to its ballistic guns only.</p>
<details id="as-banks"><summary>Weapon bank</summary>
<p>Choose main hull mounts controlled by this section. Fit a Light Autocannon in every loadout to make a mount available.</p>
<div id="as-mounts"></div>
<label>Damage after loss (%)<input type="number" step="1" min="0" max="100" id="as-reserveGun"></label>
<p>Zero stops firing. A linked backup must survive to provide reserve damage. Without a link the main hull supplies it. Applies at impact, before armor. Final hull damage can differ.</p>
</details><p id="as-floor"></p><p id="as-surge" class="warn" hidden>Loss of flux capacity can overload the ship if current flux exceeds the new limit.</p></details>
<p id="as-linkInfo"></p><strong id="as-effective" role="status"></strong>

<p>Preview only. The exported ship starts intact. Shares return when a repaired section rejoins combat.</p>
</details><details id="as-function"><summary>Section capabilities</summary>
<label for="as-cargo">Cargo storage · units</label>
<input id="as-cargo" type="number" step="1" min="0" aria-describedby="as-note">
<label for="as-fuel">Fuel storage · units</label>
<input id="as-fuel" type="number" step="1" min="0" aria-describedby="as-note">
<label for="as-berths">Crew quarters · berths</label>
<input id="as-berths" type="number" step="1" min="0" aria-describedby="as-note as-reserve">
<p id="as-reserve"></p>
<label for="as-thrust">Propulsion share · %</label>
<input id="as-thrust" type="number" step="1" min="0" max="100" aria-describedby="as-drive as-status">
<p id="as-drive" aria-live="polite"></p>
<p id="as-note">Crew and marines share berths. Set all fields to zero for a structural section.</p>
<div class="as-row"><button id="as-copy">Duplicate</button><button id="as-order">Move up</button></div>
</details><div class="as-line"></div>
<div class="as-row"><label for="as-hp">Preview health</label><output id="as-health"></output></div>
<input id="as-hp" type="range" min="0" max="100" step="1" value="100">
<label class="as-check"><input id="as-gone" type="checkbox"> Preview detached section</label>
<button id="as-restore">Restore preview</button></fieldset>
<label class="as-check"><input id="as-fx" type="checkbox"> Include smoke, sparks &amp; fire</label>
<label class="as-check"><input id="as-mission" type="checkbox"> Include a flight mission</label>
<p id="as-summary"></p><p>Keeps base emitters, launch bays, hull geometry, stock engine styles and configured defenses. Systems run on the base hull. Exports named loadouts with their fitted mounts. Unfitted mounts are omitted. Save assembly separately.</p></aside></div>
<footer><button id="as-review" hidden>Review differences</button><span id="as-status" role="status"></span><button id="as-export">Export standalone ship</button></footer>
<input type="file" id="as-file" accept=".json,.shipwright" hidden>`;
export function installAssembly(read: () => Project, documents: () => Project[] = () => [read()]) {
  const panel = document.createElement('dialog');
  panel.id = 'assemblyDialog';
  panel.setAttribute('aria-labelledby', 'as-title');
  panel.innerHTML = html;
  document.body.append(panel);
  const el = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    panel.querySelector<T>('#as-' + id)!;
  for (const [name, body] of trials) {
    const row = document.createElement('details'),
      head = document.createElement('summary'),
      text = document.createElement('p');
    head.textContent = name;
    text.textContent = body;
    row.append(head, text);
    el('trials').append(row);
  }
  const field = (id: string) => el<HTMLInputElement>(id);
  const canvas = el<HTMLCanvasElement>('canvas'),
    c = canvas.getContext('2d')!,
    list = el<HTMLSelectElement>('list');
  const message = (text: string) => {
    el('status').textContent = text;
  };
  let design: Design,
    key = 0,
    scale = 1,
    dragging = false,
    dirty = false,
    busy = false;
  const history: Design[] = [],
    future: Design[] = [];
  const missing = new Set<number>();
  function selectedState() {
    field('gone').checked = missing.has(key);
    field('hp').value = '100';
  }
  function preview() {
    const output = el('cargoPanel');
    output.hidden = !design.parts.some(
      (p) =>
        p.arcShare ||
        p.powerShare ||
        p.capacityShare ||
        p.gunShare ||
        p.backupKey ||
        resources.some((r) => p[r]),
    );
    el('export').disabled = busy;
    el('save').disabled = busy;
    el('drive').textContent = '';
    el('reserve').textContent = '';
    try {
      const {
        cargo: a,
        fuel: b,
        berths: q,
        thrust: t,
      } = storagePlan(design.base, design.parts, missing);
      el('total').textContent =
        (t.allocated ? Math.max(t.available, 20) + '% drive · ' : '') +
        a.available +
        ' / ' +
        a.intact +
        ' cargo   ·   ' +
        b.available +
        ' / ' +
        b.intact +
        ' fuel   ·   ' +
        q.available +
        ' / ' +
        q.intact +
        ' berths';
      const n = field('load').valueAsNumber,
        f = field('aboard').valueAsNumber;
      const invalid =
        !Number.isSafeInteger(n) ||
        n < 0 ||
        n > 1e7 ||
        !Number.isSafeInteger(f) ||
        f < 0 ||
        f > b.intact;
      el('drive').textContent =
        (current()?.project.hull.engineSlots.length ?? 0) +
        ' engine slots · ' +
        t.fixed +
        '% on main hull · ' +
        t.available +
        '% attached. Loss reduces speed, acceleration and burn. Minimum drive 20%. Slots show exhaust only.';
      el('reserve').textContent = q.fixed + ' main hull berths · ' + q.reserve + ' reserved for crew.';
      const warnings = [];
      if (n > a.available) {
        warnings.push(n - a.available + ' cargo over capacity');
      }
      if (f > b.available) {
        warnings.push(deferredFuel(f, b.available) + ' fuel capacity deferred');
      }
      el('risk').textContent = invalid
        ? 'Use whole units. Fuel must be 0 to ' + b.intact + '.'
        : warnings.length
          ? '⚠ ' +
            warnings.join(' · ') +
            (f > b.available ? ' · Excess fuel stays aboard until used.' : ' · Check fleet space.')
          : 'Main hull · ' + a.fixed + ' cargo / ' + b.fixed + ' fuel / ' + q.fixed + ' berths';
      el('risk').classList.toggle('warn', invalid || warnings.length > 0);
      el('trip').disabled = busy || invalid;
    } catch (err) {
      el('total').textContent = 'Check section allocation';
      el('risk').textContent = (err as Error).message;
      el('risk').classList.add('warn');
      el('trip').disabled = el('save').disabled = el('export').disabled = true;
    }
  }
  function holds() {
    const backups = new Set(design.parts.map((p) => p.backupKey));
    const nodes = design.parts
      .filter(
        (p) =>
          p.arcShare ||
          p.powerShare ||
          p.capacityShare ||
          p.gunShare ||
          p.backupKey ||
          backups.has(p.key) ||
          resources.some((r) => p[r]),
      )
      .map((p) => {
        const label = document.createElement('label'),
          box = document.createElement('input');
        box.setAttribute(
          'aria-label',
          p.key +
            ' · ' +
            (p.label || p.project.hull.hullName) +
            ' attached in preview, ' +
            (p.cargo ?? 0) +
            ' cargo and ' +
            (p.fuel ?? 0) +
            ' fuel and ' +
            (p.berths ?? 0) +
            ' berths',
        );
        box.setAttribute(
          'aria-label',
          box.getAttribute('aria-label') +
            ' / ' +
            (p.arcShare ?? 0) +
            ' degrees / ' +
            (p.powerShare ?? 0) +
            ' percent cooling',
        );
        box.setAttribute(
          'aria-label',
          box.getAttribute('aria-label') +
            ' / ' +
            (p.capacityShare ?? 0) +
            ' percent flux capacity / ' +
            (p.gunShare ?? 0) +
            ' percent ballistic damage' +
            (p.backupKey ? ' / backup ' + p.backupKey : ''),
        );
        box.type = 'checkbox';
        box.checked = !missing.has(p.key);
        box.dataset.hold = String(p.key);
        label.className = 'as-check';
        label.append(
          box,
          p.key +
            ' · ' +
            (p.label || p.project.hull.hullName) +
            ' · ' +
            [
              ...resources.filter((r) => p[r]).map((r) => p[r] + (r === 'thrust' ? '% drive' : ' ' + r)),
              p.arcShare && p.arcShare + ' deg',
              p.powerShare && p.powerShare + '% cooling',
              p.capacityShare && p.capacityShare + '% flux',
              p.gunShare && p.gunShare + '% ballistic',
              p.backupKey && 'backup #' + p.backupKey,
            ]
              .filter(Boolean)
              .join(' / '),
        );
        box.onchange = () => {
          if (box.checked) {
            missing.delete(p.key);
          } else {
            missing.add(p.key);
          }
          if (key === p.key) {
            selectedState();
          }
          preview();
          draw();
        };
        return label;
      });
    el('holds').replaceChildren(...nodes);
    preview();
  }
  field('aboard').oninput = field('load').oninput = preview;
  el('trip').onclick = () => {
    const plan = storagePlan(design.base, design.parts, missing);
    compareVariants(design.base, initialVariants(design.base), true, true, [], {
      thrust: plan.thrust.available,
      available: plan.cargo.available,
      berths: plan.berths.available,
      tank: plan.fuel.available,
      aboard: field('aboard').valueAsNumber,
      load: field('load').valueAsNumber,
    });
  };
  const sprites = new Map<string, HTMLImageElement>();
  const precision = installPrecision(el('precision'), draw, (change) => {
    const p = current();
    if (!p || busy || dragging) {
      return;
    }
    remember();
    resetPreview();
    Object.assign(p, change);
    update(true);
  });
  function current() {
    return design.parts.find((p) => p.key === key);
  }
  function resetPreview() {
    wreck.value = 'cleared';
    for (const id of ['dx', 'dy', 'spin']) {
      field(id).value = '0';
    }
    missing.clear();
    field('hp').value = '100';
    field('gone').checked = false;
  }
  const animation = effectFrames(paintFrame);
  function remember() {
    history.push(structuredClone(design));
    if (history.length > 25) {
      history.shift();
    }
    future.length = 0;
    dirty = true;
    message('Unsaved assembly · original projects unchanged');
  }

  const view = assemblyView(
    canvas,
    () => !busy && !dragging,
    () => scale,
    (next) => {
      scale = next;
      // Camera changes preserve model-space collision results.
      paintFrame();
    },
  );
  function fit() {
    let w = 1,
      h = 1;
    for (const p of [{ key: 0, x: 0, y: 0, project: design.base }, ...design.parts]) {
      const a = p.project.hull;
      const [u, v] = extent(a, p);
      w = Math.max(w, u);
      h = Math.max(h, v);
    }
    if (el<HTMLDetailsElement>('links').open && design.base.defense?.type === 'FRONT') {
      const {
        shieldCenter: [f, l],
        shieldRadius: r,
      } = design.base.hull;
      w = Math.max(w, Math.abs(l) + r);
      h = Math.max(h, Math.abs(f) + r);
    }
    if (el<HTMLDetailsElement>('inspect').open && field('scans').checked) {
      for (const p of design.parts) {
        const r = p.project.hull.collisionRadius;
        w = Math.max(w, Math.abs(p.x) + r);
        h = Math.max(h, Math.abs(p.y) + r);
      }
    }
    scale = view.zoom * 0.42 * Math.min(canvas.clientWidth / w, canvas.clientHeight / h);
  }
  function center(part: Part) {
    return [view.x + scale * part.x, view.y - scale * part.y];
  }
  function bounds(part: Part): [number, number, number, number] {
    const hull = part.project.hull,
      [centerX, centerY] = center(part);
    return [
      centerX - hull.center[0] * scale,
      centerY - (hull.height - hull.center[1]) * scale,
      hull.width * scale,
      hull.height * scale,
    ];
  }
  if (new URLSearchParams(location.search).has('input')) {
    window.addEventListener('lab-mode', draw);
  }
  let report: ReturnType<typeof inspectSections> | undefined;
  const grid = assemblyGrid();
  let outlines: { scale: number; paths: Path2D[] } | undefined;
  let support: ReturnType<typeof parentPlan> | undefined;
  function clearModelDrawing() {
    report = undefined;
    outlines = undefined;
    support = undefined;
  }
  function inspect() {
    report ??= inspectSections(design.parts, missing);
    const { items, keys, contacts, scans, unknown, empty } = report;
    const label =
      'Scan overlaps: ' +
      scans +
      ' / Outline contacts: ' +
      contacts +
      ' (amber).' +
      (unknown || empty
        ? ' Partial check: ' + unknown + ' unchecked pairs, ' + empty + ' missing outlines.'
        : '');
    if (el('totals').textContent !== label) {
      el('totals').textContent = label;
    }
    if (el('contact').disabled === !!keys.length) {
      el('contact').disabled = !keys.length;
    }
    c.save();
    c.translate(view.x, view.y);
    if (outlines?.scale !== scale) {
      const paths = items.map(({ outline }) => {
        const path = new Path2D();
        for (const [horizontal, vertical] of outline) {
          path.lineTo(horizontal * scale, vertical * scale);
        }
        path.closePath();
        return path;
      });
      outlines = { scale, paths };
    }
    const showPaths = field('paths').checked,
      showScans = field('scans').checked;
    for (const [index, { x, y, r, key: sectionKey }] of items.entries()) {
      if (showPaths) {
        c.strokeStyle = '#e3dff0';
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(x * scale, y * scale);
        c.stroke();
      }
      if (showScans) {
        c.strokeStyle = '#bbabfa';
        c.beginPath();
        c.setLineDash([5, 4]);
        c.arc(x * scale, y * scale, r * scale, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
      }
      c.strokeStyle = keys.includes(sectionKey) ? '#ffb55e' : '#8de6da';
      c.lineWidth = keys.includes(sectionKey) ? 3 : 1.5;
      c.stroke(outlines.paths[index]);
      c.lineWidth = 1;
    }
    c.restore();
  }
  const rays = el<HTMLDetailsElement>('rays'),
    axis = el<HTMLSelectElement>('axis');
  rays.ontoggle = () => draw();
  const origin = el<HTMLSelectElement>('origin'),
    wreck = el<HTMLSelectElement>('wreck');
  origin.onchange = wreck.onchange = axis.onchange = () => draw();
  const driftFields = ['dx', 'dy', 'spin'].map((id) => field(id));
  for (const input of driftFields) {
    input.oninput = () => draw();
  }
  field('distance').oninput = () => draw();
  function draw() {
    clearModelDrawing();
    paintFrame();
  }
  function paintFrame() {
    animation.stop();
    if (!panel.open) {
      return;
    }
    const w = canvas.width,
      h = canvas.height;
    grid.paint(c, w, h);
    const health = Number(field('hp').value),
      gone = field('gone').checked || health === 0;

    const healthLabel = gone ? 'Detached' : health + '%';
    if (el('health').textContent !== healthLabel) {
      el('health').textContent = healthLabel;
    }
    const hint = current()
      ? gone
        ? 'Detached preview'
        : health < 100
          ? 'Damage preview'
          : 'Drag to move · Ctrl + drag to rotate · Middle drag to pan'
      : 'Single hull · attach a section or export as is';
    if (el('mode').textContent !== hint) {
      el('mode').textContent = hint;
    }
    for (const p of [{ key: 0, x: 0, y: 0, project: design.base }, ...design.parts]) {
      const selected = p.key === key && key !== 0;
      if (missing.has(p.key) || (selected && gone)) {
        continue;
      }
      const box = bounds(p),
        [x, y] = center(p);
      const url = p.project.image;
      let img = sprites.get(url);
      if (!img) {
        img = new Image();
        sprites.set(url, img);
        img.onload = draw;
        img.src = url;
      }
      c.save();
      c.translate(x, y);
      c.rotate(radians(p));
      c.translate(-x, -y);
      if (img.naturalWidth) {
        c.drawImage(img, ...box);
      }
      if ('thrust' in p && p.thrust) {
        // Existing ship-space slots rotate with their section. Only draw an exhaust guide.
        for (const slot of p.project.hull.engineSlots) {
          if (!slot.width || !slot.length) {
            continue;
          }
          const [forward, port] = slot.location;
          c.save();
          c.translate(x - port * scale, y - forward * scale);
          c.rotate((-slot.angle * Math.PI) / 180);
          c.fillStyle = selected && health < 78 ? '#ffba67' : '#84eee7';
          const halfWidth = slot.width * scale * 0.5;
          c.beginPath();
          c.moveTo(-halfWidth, 0);
          c.lineTo(halfWidth, 0);
          c.lineTo(0, -slot.length * scale);
          c.fill();
          c.restore();
        }
      }
      if (!selected) {
        c.restore();
        continue;
      }
      c.strokeStyle = '#86ecdf';
      c.setLineDash([5, 4]);
      c.strokeRect(...box);
      c.setLineDash([]);
      c.fillStyle = '#86ecdf';
      c.fillRect(x - 6, y - 1, 12, 2);
      c.fillRect(x - 1, y - 6, 2, 12);
      axisProbe(
        c,
        x,
        y,
        box[2],
        box[3],
        p.angle ?? 0,
        dragging ? (rotating ? 'Rotate' : 'Move') : 'Section',
      );
      if (design.effects && health < 95) {
        const t =
          document.documentElement.dataset.motion === 'reduce' ||
          matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 0
            : performance.now() / 1000;
        const sign = p.x < 0 ? -1 : 1,
          edge = x + sign * box[2] * 0.34;
        c.save();
        for (let i = 0; i < 32; i++) {
          const v = (t * 0.74 + i * 0.137) % 1,
            X = edge + sign * v * 63,
            Y = y + v * 58 + 13 * Math.cos(i);
          const r = (10 + v * 23) * (1 - health / 170),
            g = c.createRadialGradient(X, Y, 0, X, Y, r);
          g.addColorStop(0, 'rgba(172,174,175,' + 0.34 * (1 - v) + ')');
          g.addColorStop(1, 'transparent');
          c.fillStyle = g;
          c.fillRect(X - r, Y - r, 2 * r, 2 * r);
          if (health < 78 && i % 3 === 0) {
            c.fillStyle = '#ffcb68';
            c.fillRect(edge + sign * v * 87, y + v * Math.sin(i) * 68, 3, 2);
          }
          if (health < 50) {
            c.globalCompositeOperation = 'lighter';
            c.fillStyle = 'rgba(255,66,8,.35)';
            c.beginPath();
            c.arc(edge + sign * v * 12, y + 18 * Math.sin(i + v), 8 * (1 - v), 0, Math.PI * 2);
            c.fill();
            c.globalCompositeOperation = 'source-over';
          }
        }
        c.restore();
        if (t) {
          animation.request();
        }
      }
      c.restore();
    }
    if (el<HTMLDetailsElement>('links').open && current()) {
      try {
        if (!support) {
          const plan = parentPlan(design.base, design.parts, missing);
          const result =
            'Parent: ' +
            (design.base.defense?.type === 'FRONT' ? plan.coverage + ' deg / ' : '') +
            plan.remaining +
            '% dissipation';
          const extra =
            plan.capacity || plan.guns || design.parts.some((p) => p.backupKey)
              ? ' / ' +
                plan.flux +
                '% flux capacity / ' +
                plan.damage +
                '% ballistic damage' +
                (plan.active.length ? ' / Backup active for #' + plan.active.join(', #') : '') +
                (design.parts.some((p) => p.backupKey && missing.has(p.backupKey))
                  ? ' / Backup unavailable'
                  : '')
              : '';
          const banks = plan.banks
            .map((b) => b.slot + ' ' + (b.percent ? b.percent + '%' : 'offline'))
            .join(' / ');
          if (el('effective').textContent !== result + extra + (banks ? ' / ' + banks : '')) {
            el('effective').textContent = result + extra + (banks ? ' / ' + banks : '');
          }
          const floor =
            'Main hull reserve: ' +
            (design.base.defense?.type === 'FRONT'
              ? design.base.defense.arc - plan.arc + ' deg, '
              : '') +
            (100 - plan.capacity) +
            '% capacity, ' +
            (100 - plan.guns) +
            '% ballistic, ' +
            (100 - plan.power) +
            '% cooling.';
          el('surge').hidden = !plan.capacity;
          if (el('floor').textContent !== floor) {
            el('floor').textContent = floor;
          }
          support = plan;
        }
        const plan = support;
        for (const a of design.parts) {
          if (!a.backupKey) {
            continue;
          }
          const b = design.parts.find((p) => p.key === a.backupKey);
          if (!b) {
            continue;
          }
          c.save();
          c.lineWidth = 2;
          c.strokeStyle = missing.has(b.key)
            ? '#ff9868'
            : plan.active.includes(a.key)
              ? '#7df0c6'
              : '#bcb8fd';
          if (!plan.active.includes(a.key)) {
            c.setLineDash([6, 5]);
          }
          c.beginPath();
          c.moveTo(...(center(a) as [number, number]));
          c.lineTo(...(center(b) as [number, number]));
          c.stroke();
          c.restore();
        }
        if (design.base.defense?.type === 'FRONT') {
          const hull = design.base.hull,
            [f, l] = hull.shieldCenter;
          const x = view.x - l * scale,
            y = view.y - f * scale;
          c.save();
          for (const a of [design.base.defense.arc, plan.coverage]) {
            const angle = (a * Math.PI) / 360;
            c.beginPath();
            c.arc(x, y, hull.shieldRadius * scale, -Math.PI / 2 - angle, -Math.PI / 2 + angle);
            c.setLineDash(a === plan.coverage ? [] : [4, 5]);
            c.strokeStyle = a === plan.coverage ? '#89dfff' : '#ffaf7a';
            c.lineWidth = 2;
            c.stroke();
          }
          c.restore();
        }
      } catch (e) {
        el('effective').textContent = (e as Error).message;
      }
    }
    if (rays.open) {
      const priorKey = origin.value;
      const sources = [
        { key: 0, name: 'Parent hull' },
        ...design.parts.map((p) => ({
          key: p.key,
          name: '#' + p.key + ' · ' + p.project.hull.hullName,
        })),
      ];
      if (
        sources.length !== origin.length ||
        sources.some(
          (item, index) =>
            String(item.key) !== origin.options[index].value || item.name !== origin.options[index].text,
        )
      ) {
        origin.replaceChildren(...sources.map((item) => new Option(item.name, String(item.key))));
        if (sources.some((item) => String(item.key) === priorKey)) {
          origin.value = priorKey;
        }
      }
      const source = design.parts.find((p) => p.key === Number(origin.value));
      const lost = source && missing.has(source.key);
      const slots = lost ? [] : editable(source?.project ?? design.base);
      if (
        axis.length !== slots.length ||
        slots.some((slot, index) => slot.id !== axis.options[index].value)
      ) {
        const prior = axis.value;
        axis.replaceChildren(...slots.map((slot) => new Option(slot.id, slot.id)));
        if (slots.some((slot) => slot.id === prior)) {
          axis.value = prior;
        }
      }
      const slot = slots[axis.selectedIndex],
        distance = field('distance');
      let summary = slot
        ? 'Enter 1–50,000 whole units.'
        : lost
          ? 'Source detached · choose an attached section.'
          : 'No editable weapon mounts.';
      const moving = wreck.value === 'shift';
      el('drift').hidden = !moving;
      const valid = !moving || driftFields.every((input) => input.value && input.checkValidity());
      if (!valid) {
        summary = 'Enter a valid displacement and rotation.';
      }
      if (valid && slot && distance.value && distance.checkValidity()) {
        const absent = new Set(missing);
        if (gone) {
          absent.add(key);
        }
        const parts = moving
          ? previewDebris(
              design.parts,
              absent,
              field('dx').valueAsNumber,
              field('dy').valueAsNumber,
              field('spin').valueAsNumber,
            )
          : design.parts;
        const { start, end, crossed, unknown } = sectionPath(
          slot,
          source ? [{ key: 0, x: 0, y: 0, project: design.base }, ...parts] : parts,
          wreck.value !== 'cleared' ? new Set() : absent,
          distance.valueAsNumber,
          source,
        );
        summary =
          (crossed.length
            ? 'Crosses ' +
              crossed
                .map((id) =>
                  id === 0
                    ? 'parent hull'
                    : (absent.has(id)
                        ? 'possible wreck #'
                        : id === key && health < 100
                          ? 'damaged section #'
                          : 'section #') + id,
                )
                .join(', ') +
              '.'
            : 'No known crossing.') + (unknown.length ? ' Missing outlines: ' + unknown.join(', ') : '');
        c.save();
        c.translate(view.x, view.y);
        if (moving && !absent.size) {
          summary = 'Use Preview detached section to test wreck movement.';
        } else if (crossed.some((id) => absent.has(id))) {
          summary = 'Possible obstruction after destruction · ' + summary;
        }
        if (wreck.value !== 'cleared') {
          c.save();
          c.setLineDash([3, 5]);
          c.strokeStyle = '#90d8ff';
          c.fillStyle = '#90d8ff21';
          for (const part of parts) {
            if (!absent.has(part.key)) {
              continue;
            }
            const { outline } = shape(part);
            if (outline.length < 3) {
              continue;
            }
            c.beginPath();
            for (const [x, y] of outline) {
              c.lineTo(x * scale, y * scale);
            }
            c.closePath();
            c.fill();
            c.stroke();
          }
          c.restore();
        }
        c.strokeStyle = crossed.length ? '#90d8ff' : '#90e9db';
        c.setLineDash([6, 3]);
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(start[0] * scale, start[1] * scale);
        c.lineTo(end[0] * scale, end[1] * scale);
        c.stroke();
        c.restore();
      }
      if (el('cross').textContent !== summary) {
        el('cross').textContent = summary;
      }
    }
    if (el<HTMLDetailsElement>('inspect').open) {
      inspect();
    }
    if (!gone) {
      precision.draw(c, scale, view.x, view.y);
    }
  }
  function renderList() {
    const query = field('search').value.toLowerCase().trim();
    const options = design.parts.map(
      (p) =>
        new Option(
          [p.group, p.key, p.label || p.project.hull.hullName].filter(Boolean).join(' · '),
          String(p.key),
        ),
    );
    list.replaceChildren(...options.filter((o) => o.text.toLowerCase().includes(query)));
    list.value = String(key);
  }
  field('search').oninput = () => {
    renderList();
    if (list.selectedIndex < 0 && list.options.length) {
      key = Number(list.options[0].value);
      selectedState();
      update();
    }
  };
  const template = () => el<HTMLSelectElement>('kind').value as keyof typeof templates | 'structure';
  function room() {
    const p = current(),
      kind = template();
    el('room').textContent = 'Independent damage. No capacity assigned.';
    if (!p || kind === 'structure') {
      return;
    }
    try {
      const t = storagePlan(
        design.base,
        design.parts.filter((q) => q !== p),
      )[kind];
      el('room').textContent =
        t.fixed -
        t.reserve +
        ' available here · ' +
        (assign(design.base, design.parts, p, kind)[kind] ?? 0) +
        ' proposed. Lost while destroyed.';
    } catch (e) {
      el('room').textContent = (e as Error).message;
    }
  }
  for (const k of ['integrity', 'plating', 'fluxPool', 'cooling'] as const) {
    const input = field(k),
      [lo, hi] = limits[k];
    input.min = String(lo);
    input.max = String(hi);
    input.onchange = () => {
      const p = current();
      if (!p) {
        return;
      }
      const v = input.valueAsNumber;
      try {
        durability({ ...p, [k]: v });
      } catch (e) {
        input.value = String(p[k] ?? limits[k][2]);
        message((e as Error).message);
        return;
      }
      if (v !== (p[k] ?? limits[k][2])) {
        remember();
        p[k] = v;
        update();
      }
    };
  }
  el('contact').onclick = () => {
    const next = nextContributor(report?.keys ?? [], key);
    if (next === undefined) {
      return;
    }
    field('search').value = '';
    key = next;
    selectedState();
    update();
  };
  el('inspect').ontoggle =
    field('scans').onchange =
    field('paths').onchange =
      () => {
        clearModelDrawing();
        if (panel.open && design) {
          fit();
          draw();
        }
      };
  el('links').ontoggle = () => {
    if (panel.open && design) {
      fit();
      draw();
    }
  };
  for (const name of ['arcShare', 'powerShare', 'capacityShare', 'gunShare'] as const) {
    field(name).onchange = () => {
      const part = current(),
        v = field(name).valueAsNumber;
      if (!part) {
        return;
      }
      try {
        parentPlan(
          design.base,
          design.parts.map((q) => (q === part ? { ...q, [name]: v } : q)),
        );
        if (v === (part[name] ?? 0)) {
          return;
        }
        remember();
        if (v) {
          part[name] = v;
        } else {
          delete part[name];
        }
        update();
        message('Parent support updated. Save assembly to keep it.');
      } catch (e) {
        field(name).value = String(part[name] ?? 0);
        message((e as Error).message);
      }
    };
  }
  const reserveGun = field('reserveGun');
  function configureBank(slots: string[], reserve: number) {
    const selectedSection = current();
    if (!selectedSection) {
      return;
    }
    const bank = slots.length ? { slots, reserve } : undefined;
    try {
      parentPlan(
        design.base,
        design.parts.map((q) => (q === selectedSection ? { ...q, bank } : q)),
      );
      remember();
      if (bank) {
        selectedSection.bank = bank;
      } else {
        delete selectedSection.bank;
      }
      update();
    } catch (e) {
      update();
      message((e as Error).message);
    }
  }
  reserveGun.onchange = () => configureBank(current()?.bank?.slots ?? [], reserveGun.valueAsNumber);
  function showBank() {
    const selectedSection = current(),
      root = el('mounts');
    root.replaceChildren();
    reserveGun.disabled = !selectedSection?.bank;
    reserveGun.value = String(selectedSection?.bank?.reserve ?? 0);
    if (!panel.open || !selectedSection || !el<HTMLDetailsElement>('banks').open) {
      return;
    }
    const slots = selectedSection.bank?.slots ?? [];
    const available = candidates(design.base).map((s) => s.id);
    for (const id of new Set([...available, ...slots])) {
      const label = document.createElement('label'),
        box = document.createElement('input');
      label.className = 'as-check';
      box.type = 'checkbox';
      box.checked = slots.includes(id);
      const owner = design.parts.find((q) => q !== selectedSection && q.bank?.slots.includes(id));
      box.disabled = !!owner && !box.checked;
      label.append(
        box,
        id + (owner ? ' · section ' + owner.key : !available.includes(id) ? ' · remove stale link' : ''),
      );
      box.onchange = () => {
        configureBank(
          box.checked ? [...slots, id] : slots.filter((s) => s !== id),
          selectedSection.bank?.reserve ?? 0,
        );
        root.querySelectorAll('input')[available.indexOf(id)]?.focus();
      };
      root.append(label);
    }
    if (!root.childElementCount) {
      root.textContent = 'No compatible mounts yet.';
    }
  }
  el('banks').ontoggle = showBank;
  const backup = el<HTMLSelectElement>('backup');
  backup.onchange = () => {
    const a = current();
    if (!a) {
      return;
    }
    const to = Number(backup.value) || undefined;
    if (to === a.backupKey) {
      return;
    }
    try {
      parentPlan(
        design.base,
        design.parts.map((q) => (q === a ? { ...q, backupKey: to } : q)),
      );
      remember();
      if (to) {
        a.backupKey = to;
      } else {
        delete a.backupKey;
      }
      update();
      message(to ? 'Backup linked. Preview loss to test it.' : 'Backup removed.');
    } catch (e) {
      backup.value = String(a.backupKey ?? 0);
      message((e as Error).message);
    }
  };
  el('kind').onchange = room;
  for (const prop of ['label', 'group'] as const) {
    field(prop).onchange = () => {
      const p = current();
      if (!p) {
        return;
      }
      remember();
      p[prop] = field(prop).value.trim();
      field('search').value = '';
      update();
    };
  }
  el('apply').onclick = () => {
    const p = current();
    if (!p) {
      return;
    }
    try {
      const q = assign(design.base, design.parts, p, template());
      remember();
      design.parts[design.parts.indexOf(p)] = q;
      update(true);
      el<HTMLDetailsElement>('function').open = true;
      message('Component updated · Undo restores previous shares.');
    } catch (e) {
      message((e as Error).message);
    }
  };
  for (const [id, op] of [
    ['turn', 'rotate'],
    ['flip', 'mirror'],
    ['clone', 'copy'],
    ['shift', 'move'],
  ] as const) {
    el(id).onclick = () => {
      const p = current();
      if (!p) {
        return;
      }
      try {
        const parts = organize(
          design.parts,
          p,
          op,
          field('dx').valueAsNumber,
          field('dy').valueAsNumber,
        );
        storagePlan(design.base, parts);
        const n = design.parts.length;
        remember();
        design.parts = parts;
        if (op === 'copy') {
          key = parts[n].key;
        }
        field('search').value = '';
        update(true);
        selectedState();
      } catch (e) {
        message((e as Error).message);
      }
    };
  }
  function update(refit = false) {
    if (refit) {
      field('search').value = '';
    }
    retainImages(sprites, new Set([design.base.image, ...design.parts.map((p) => p.project.image)]));
    if (!current()) {
      key = design.parts[0]?.key ?? 0;
    }
    precision.update(
      current(),
      [
        { identity: design.base, pic: design.base, pose: { x: 0, y: 0 } },
        ...design.parts
          .filter((p) => p !== current())
          .map((p) => ({ identity: p, pic: p.project, pose: p })),
      ],
      current()?.project,
    );
    renderList();
    const section = current()?.project,
      load = section?.variants;
    el('energy').hidden = !section?.defense && !load?.entries.some((a) => a.fits.length);
    el('armament').textContent = section
      ? armament(section, current()?.cooling ?? limits.cooling[2])
      : '';
    el('library').hidden = !current();
    if (list.selectedIndex < 0 && current()) {
      field('search').value = '';
      renderList();
    }
    for (const k of ['integrity', 'plating', 'fluxPool', 'cooling'] as const) {
      field(k).value = String(current()?.[k] ?? limits[k][2]);
    }
    for (const name of ['arcShare', 'powerShare', 'capacityShare', 'gunShare'] as const) {
      field(name).value = String(current()?.[name] ?? 0);
    }
    showBank();
    backup.disabled = !current();
    backup.replaceChildren(
      new Option('None', '0'),
      ...design.parts
        .filter((p) => p.key !== key)
        .map((p) => new Option('#' + p.key + ' ' + (p.label || p.project.hull.hullName), String(p.key))),
    );
    backup.value = String(current()?.backupKey ?? 0);
    for (const name of ['arcShare', 'powerShare', 'capacityShare', 'gunShare']) {
      field(name).disabled = !current();
    }
    el('linkInfo').textContent =
      design.base.defense?.type === 'FRONT'
        ? 'Solid blue shows remaining coverage. Dashed amber shows lost coverage.'
        : 'Shield sharing requires a front shield on the main hull. Use zero here for other defenses.';
    field('group').value = current()?.group ?? '';
    field('label').value = current()?.label ?? '';
    el('team').hidden = !current()?.group;
    el('complex').textContent = complexity(design.base, design.parts);
    const budget = componentBudget(design.parts);
    el('budget').textContent = budget.lines.join('\n');
    el('support').hidden = !budget.support.length;
    el('systems').hidden = !budget.systems.length;
    el('outlines').hidden = !budget.outlines.length;
    room();
    list.value = String(key);
    field('name').value = design.name;
    field('fx').checked = design.effects;
    field('mission').checked = design.mission === true;
    el<HTMLFieldSetElement>('edit').disabled = !current();
    for (const r of resources) {
      field(r).value = String(current()?.[r] ?? 0);
    }
    el('function').hidden = !current();
    el('order').disabled = !current() || current() === design.parts[0];
    el('copy').disabled = !current() || design.parts.length >= sectionLimit;
    holds();
    field('angle').value = String(current()?.angle ?? 0);
    field('x').value = String(current()?.x ?? 0);
    field('y').value = String(current()?.y ?? 0);
    el('undo').disabled = !history.length;
    el('redo').disabled = !future.length;
    el('add').disabled = design.parts.length >= sectionLimit;
    field('fx').closest('label')!.hidden = !design.parts.length;
    const d = design.base.defense;
    const count = design.parts.filter((p) => p.project.defense).length;
    const deck = loadout(design.base);
    const presets = design.base.variants;
    if (presets?.entries[presets.active].wings) {
      deck.fitted = presets.entries[presets.active].wings!;
    }
    el('summary').textContent =
      (design.base.statistics
        ? design.base.hull.hullSize + ' · ' + design.base.statistics.hitpoints + ' HP'
        : 'Legacy survey cruiser') +
      ' · ' +
      variantLabel(design.base) +
      geometrySummary(design.base) +
      ' · ' +
      (deck?.capacity
        ? 'Wing slots · ' +
          deck.capacity +
          ' · ' +
          deck.fixed.length +
          ' built-in · ' +
          deck.fitted.filter(Boolean).length +
          ' fitted' +
          ' · '
        : '') +
      (design.base.systemId ? systems[design.base.systemId][0] + ' · ' : '') +
      'Defense · ' +
      (design.base.specialDefense
        ? specials[design.base.specialDefense.id]
        : d
          ? d.type + ' ' + d.arc + '°'
          : 'None') +
      (count
        ? ' · ' + count + ' shielded section' + (count === 1 ? '' : 's') + ' · independent flux'
        : '');
    if (refit) {
      el('review').hidden = !changes().length;
    }
    if (refit) {
      fit();
    }
    draw();
  }
  function resize() {
    if (panel.open && design && sizeSurface(canvas)) {
      fit();
      draw();
    }
  }
  new ResizeObserver(resize).observe(canvas);
  function replace(d: Design) {
    if (design) {
      remember();
    }
    view.reset();
    origin.replaceChildren();
    wreck.value = 'cleared';
    design = d;
    field('search').value = '';
    field('aboard').value = field('load').value = '0';
    key = 0;
    resetPreview();
    update(true);
    message('Independent assembly · preview changes never affect the original hull');
  }
  async function run(fn: () => Promise<void>) {
    if (busy) {
      return;
    }
    busy = true;
    const focus = document.activeElement as HTMLElement;
    const controls = Array.from(
      panel.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>(
        'button:not(:disabled),input:not(:disabled),select:not(:disabled)',
      ),
    );
    controls.forEach((n) => (n.disabled = true));
    try {
      await fn();
    } catch (err) {
      message(err instanceof Error ? err.message : String(err));
    } finally {
      busy = false;
      controls.forEach((n) => (n.disabled = false));
      update();
      if (panel.open) {
        focus?.focus();
      }
    }
  }

  const changes = () => review(design, read(), documents());
  function refresh(index: number, p: Project) {
    replace(refreshed(design, index, p));
    message('Assembly updated · check the preview before exporting. Undo restores the previous copy.');
  }
  function compare(exporting: boolean) {
    const rows = changes();
    if (!rows.length) {
      if (exporting) {
        void publish();
      }
      return;
    }
    reviewSnapshot(rows, exporting, (choice) => {
      if (choice === 'keep') {
        void publish();
        return;
      }
      const selected = rows.find((r) => r.index === choice)!;
      refresh(choice, selected.source);
    });
  }
  el('review').onclick = () => compare(false);
  el('source').onclick = () => refresh(0, read());
  el('example').onclick = () =>
    run(async () => {
      const example: Design = await window.desktop!.assembly('example');
      example.parts.forEach((p, i) => {
        p.cargo = [100, 150][i];
        p.fuel = [40, 30][i];
        p.berths = [60, 40][i];
        p.thrust = 25;
      });
      replace(example);
      el<HTMLDetailsElement>('function').open = true;
      message('Kestrel · uncheck a section to preview lost capacity. Plan trip compares both states.');
    });
  el('close').onclick = () => panel.close();
  panel.onclose = () => {
    if (panel.open) {
      return;
    }
    view.reset();
    animation.stop();
    dragging = false;
    moved = false;
    precision.update(undefined, []);
    clearModelDrawing();
    // Rebuilt by update on every open. Keep the model, key and history.
    backup.replaceChildren();
    list.replaceChildren();
    el('holds').replaceChildren();
    el('mounts').replaceChildren();
    grid.reset();
    releaseSurface(canvas, sprites);
  };
  panel.oncancel = (e) => {
    if (busy) {
      e.preventDefault();
    }
  };
  el('fit').onclick = () => {
    if (dragging) {
      return;
    }
    view.reset();
    fit();
    draw();
  };
  for (const kind of ['support', 'systems', 'outlines'] as const) {
    el(kind).onclick = () => {
      const next = nextContributor(componentBudget(design.parts)[kind], key);
      if (next === undefined) {
        return;
      }
      field('search').value = '';
      key = next;
      selectedState();
      update();
      if (kind === 'support') {
        el<HTMLDetailsElement>('library').open = true;
        el<HTMLDetailsElement>('links').open = true;
        el<HTMLDetailsElement>('supportOptions').open = true;
        field('capacityShare').focus();
        el('links').scrollIntoView({ block: 'start' });
      } else if (kind === 'systems') {
        el<HTMLDetailsElement>('library').open = true;
        field('integrity').closest('details')!.open = true;
        field('integrity').focus();
        field('integrity').closest('details')!.scrollIntoView({ block: 'start' });
      } else {
        list.focus();
      }
      message('Inspecting ' + list.selectedOptions[0].textContent);
    };
  }
  list.onchange = () => {
    key = Number(list.value);
    selectedState();
    update();
  };
  field('name').onchange = () => {
    remember();
    design.name = field('name').value.trim();
    update();
  };
  field('mission').onchange = () => {
    remember();
    design.mission = field('mission').checked;
    update();
  };
  field('fx').onchange = () => {
    remember();
    design.effects = field('fx').checked;
    update();
  };
  for (const axis of ['x', 'y'] as const) {
    field(axis).onchange = () => {
      const p = current(),
        v = field(axis).valueAsNumber;
      if (!p || !Number.isFinite(v) || Math.abs(v) >= 10000) {
        message('Use a position between −9999 and 9999.');
        update();
        return;
      }
      remember();
      p[axis] = v;
      update(true);
    };
  }
  field('angle').onchange = () => {
    const p = current(),
      v = field('angle').valueAsNumber;
    if (p && Number.isFinite(v)) {
      remember();
      p.angle = degrees(v);
    } else {
      message('Enter an angle in degrees.');
    }
    update(true);
  };
  for (const r of resources) {
    field(r).onchange = () => {
      const p = current(),
        n = field(r).valueAsNumber;
      if (!p || busy) {
        return;
      }
      try {
        storagePlan(
          design.base,
          design.parts.map((q) => (q === p ? { ...q, [r]: n } : q)),
        );
      } catch (err) {
        field(r).value = String(p[r] ?? 0);
        let detail = (err as Error).message;
        if (r === 'thrust') {
          detail =
            'Use 0–' +
            (100 -
              design.parts.reduce(
                (totalThrust, q) => (q === p ? totalThrust : totalThrust + (q.thrust ?? 0)),
                0,
              )) +
            '% here. Combined shares cannot exceed 100%.';
        }
        if (r === 'berths') {
          const { berths } = storagePlan(design.base, []);
          const assigned = design.parts.reduce(
            (assignedBerths, q) => (q === p ? assignedBerths : assignedBerths + (q.berths ?? 0)),
            0,
          );
          const limit = Math.max(0, berths.intact - berths.reserve - assigned);
          detail =
            'Use 0–' + limit + ' whole berths here. Keep ' + berths.reserve + ' for minimum crew.';
        }
        message(detail + ' Previous value kept.');
        return;
      }
      if (n === (p[r] ?? 0)) {
        return;
      }
      remember();
      if (n) {
        p[r] = n;
      } else {
        delete p[r];
      }
      holds();
      message('Section updated · save assembly to keep it.');
    };
  }
  el('order').onclick = () => {
    const p = current();
    if (!p) {
      return;
    }
    const i = design.parts.indexOf(p);
    if (i < 1) {
      return;
    }
    remember();
    design.parts.splice(i, 1);
    design.parts.splice(i - 1, 0, p);
    update();
  };
  el('copy').onclick = () => {
    const p = current();
    if (!p || design.parts.length >= sectionLimit) {
      return;
    }

    const copy = structuredClone(p);
    copy.key = 1;
    while (design.parts.some((q) => q.key === copy.key)) {
      copy.key++;
    }
    copy.x = p.x === 0 ? 10 : -p.x;
    while (design.parts.some((q) => q.x === copy.x && q.y === copy.y)) {
      copy.x += 10;
    }
    if (copy.x >= 10000) {
      message('Move the section away from the boundary first.');
      return;
    }
    let cleared = !!(copy.powerShare || copy.arcShare);
    delete copy.capacityShare;
    delete copy.gunShare;
    delete copy.bank;
    delete copy.backupKey;
    delete copy.powerShare;
    delete copy.arcShare;
    let plan;
    try {
      plan = storagePlan(design.base, design.parts);
    } catch {
      message('Resolve the section allocation before duplicating.');
      return;
    }
    for (const r of resources) {
      if ((copy[r] ?? 0) > plan[r].fixed - plan[r].reserve) {
        delete copy[r];
        cleared = true;
      }
    }
    remember();
    key = copy.key;
    design.parts.push(copy);
    selectedState();
    update(true);
    message(
      cleared
        ? 'Copy kept only allocations that fit. Check section capabilities.'
        : 'Copy created · check its position.',
    );
  };
  function condition() {
    if (field('gone').checked) {
      missing.add(key);
    } else {
      missing.delete(key);
    }
    holds();
    draw();
  }
  field('hp').oninput = () => {
    field('gone').checked = field('hp').value === '0';
    condition();
  };
  field('gone').onchange = () => {
    if (!field('gone').checked && field('hp').value === '0') {
      field('hp').value = '100';
    }
    condition();
  };
  el('restore').onclick = () => {
    resetPreview();
    holds();
    draw();
  };
  el('mirror').onclick = () => {
    const p = current();
    if (p) {
      remember();
      p.x = -p.x;
      update(true);
    }
  };
  el('remove').onclick = () => {
    remember();
    for (const a of design.parts) {
      if (a.backupKey === key) {
        delete a.backupKey;
      }
    }
    design.parts = design.parts.filter((p) => p.key !== key);
    resetPreview();
    update(true);
    (current() ? list : el('add')).focus();
  };
  for (const [id, src, dst] of [
    ['undo', history, future],
    ['redo', future, history],
  ] as const) {
    el(id).onclick = () => {
      if (!src.length) {
        return;
      }
      dst.push(design);
      design = src.pop()!;
      dirty = true;
      resetPreview();
      update(true);
      message('Assembly updated');
    };
  }
  let dx = 0,
    dy = 0,
    rotating = false,
    initial = 0;
  canvas.onpointerdown = (e) => {
    if (view.active || busy || dragging || e.button !== 0 || (e.ctrlKey && missing.has(key))) {
      return;
    }
    const p = e.ctrlKey
      ? current()
      : design.parts
          .slice()
          .reverse()
          .find((part) => {
            if (missing.has(part.key)) {
              return false;
            }
            const [x, y, w, h] = bounds(part),
              [cx, cy] = center(part);
            return contains(e.offsetX - cx, e.offsetY - cy, radians(part), x - cx, y - cy, w, h);
          });
    if (!p) {
      return;
    }
    const same = key === p.key;
    key = p.key;
    selectedState();
    if (!same) {
      update();
    } else {
      draw();
    }
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = center(p);
    dx = e.offsetX - x;
    dy = e.offsetY - y;
    dragging = true;
    rotating = e.ctrlKey;
    initial = p.angle ?? 0;
    if (rotating) {
      canvas.style.cursor = 'crosshair';
      el('mode').textContent = 'Rotating around the attachment point';
    }
  };
  let moved = false;
  canvas.onpointermove = (e) => {
    const p = current();
    if (!p || !dragging || busy) {
      return;
    }
    if (rotating) {
      const [cx, cy] = center(p),
        u = e.offsetX - cx,
        v = e.offsetY - cy;
      const next = turn(initial, dx, dy, u, v);
      if (next === undefined) {
        return;
      }
      if (next === (p.angle ?? 0)) {
        return;
      }
      if (!moved) {
        remember();
      }
      moved = true;
      p.angle = next;
      field('angle').value = String(next);
      draw();
      return;
    }
    if (!moved) {
      remember();
    }
    moved = true;
    const clamp = (n: number) => Math.max(-9999, Math.min(9999, Math.round(n)));
    Object.assign(
      p,
      precision.move(
        [(e.offsetX - dx - view.x) / scale, (view.y - e.offsetY + dy) / scale],
        scale,
        e.altKey,
        clamp,
      ),
    );
    field('x').value = String(p.x);
    field('y').value = String(p.y);
    draw();
  };
  canvas.onlostpointercapture = () => {
    if (!dragging) {
      return;
    }
    precision.release();
    dragging = moved = false;
    canvas.style.cursor = '';
    update(rotating);
    rotating = false;
  };
  el('templateSave').onclick = () =>
    run(async () => {
      const selected = current();
      if (!selected) {
        return;
      }
      const parts = design.parts.filter((p) =>
        selected.group ? p.group === selected.group : p === selected,
      );
      const subset = parts.map((p) =>
        p.backupKey && !parts.some((q) => q.key === p.backupKey) ? { ...p, backupKey: undefined } : p,
      );
      const saved = await window.desktop!.assembly('save', {
        ...design,
        parts: subset,
        name: 'Component template',
      });
      message(
        saved ? 'Saved assembly copy with base and ' + parts.length + ' section(s).' : 'Save canceled',
      );
    });
  const file = field('file');
  for (const mode of ['add', 'open', 'insert']) {
    el(mode).onclick = () => {
      file.dataset.mode = mode;
      file.value = '';
      if (!window.desktop?.exploreRead) {
        file.click();
        return;
      }
      void window.desktop
        .exploreRead('assembly')
        .then((picked) => {
          if (picked === false) {
            file.click();
            return;
          }
          if (!picked) {
            return;
          }
          const transfer = new DataTransfer();
          transfer.items.add(new File([picked.bytes], picked.name));
          file.files = transfer.files;
          file.dispatchEvent(new Event('change'));
        })
        .catch((error) => message(String(error)));
    };
  }
  file.onchange = () =>
    run(async () => {
      const f = takeSelectedFile(file);
      if (!f) {
        return;
      }
      if (f.size > 50000000) {
        throw Error('Choose a file smaller than 50 MB.');
      }
      const text = await f.text();
      if (file.dataset.mode !== 'add') {
        const d: Design = JSON.parse(text);
        if (
          d.version !== 1 ||
          typeof d.name !== 'string' ||
          typeof d.effects !== 'boolean' ||
          !Array.isArray(d.parts) ||
          d.parts.length > sectionLimit
        ) {
          throw Error('Choose a saved assembly.');
        }
        const ids = new Set();
        for (const p of d.parts) {
          durability(p);
          if (
            [p.group, p.label].some((v) => v !== undefined && (typeof v !== 'string' || v.length > 36))
          ) {
            throw Error('Invalid section name.');
          }
          if (p.angle !== undefined && (!Number.isFinite(p.angle) || p.angle < 0 || p.angle >= 360)) {
            throw Error('Invalid section rotation.');
          }
          if (
            !Number.isInteger(p.key) ||
            p.key < 1 ||
            ids.has(p.key) ||
            ![p.x, p.y].every((n) => Number.isFinite(n) && Math.abs(n) < 10000)
          ) {
            throw Error('Invalid attachment.');
          }
          ids.add(p.key);
          assertProject(p.project);
        }
        assertProject(d.base);
        storagePlan(d.base, d.parts);
        parentPlan(d.base, d.parts);
        if (file.dataset.mode === 'insert') {
          const parts = appendSections(design.parts, d.parts);
          remember();
          key = parts[design.parts.length].key;
          design.parts = parts;
          resetPreview();
          update(true);
          message('Imported ' + d.parts.length + ' sections. Review position and assign shares.');
          return;
        }
        replace(d);
        dirty = false;
        message('Opened ' + d.name);
      } else {
        attach(parseProject(text));
      }
    });
  el('save').onclick = () =>
    run(async () => {
      const saved = await window.desktop!.assembly('save', design);
      if (saved) {
        dirty = false;
        message('Saved ' + saved);
      } else {
        message('Save canceled');
      }
    });
  el('export').onclick = () => compare(true);
  const publish = () =>
    run(async () => {
      const result = await window.desktop!.assembly('export', design);
      message(result ? 'Created ' + result : 'Export canceled');
    });
  function attach(project: Project) {
    if (design.parts.length >= sectionLimit) {
      message('Lab limit reached.');
      return;
    }
    remember();
    key = Math.max(0, ...design.parts.map((p) => p.key)) + 1;
    const x = Math.min(9999, Math.round((design.base.hull.width + project.hull.width) * 0.42));
    design.parts.push({ project, key, x, y: 0 });
    resetPreview();
    update(true);
  }
  panel.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement).matches('input,textarea')) {
      return;
    }
    const k = e.key.toLowerCase();
    if (k !== 'z' && k !== 'y') {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (!view.active && !busy && !dragging && !e.repeat) {
      el(k === 'y' || e.shiftKey ? 'redo' : 'undo').click();
    }
  });
  function open() {
    if (!design) {
      design = fromBase(read());
    }
    panel.showModal();
    sizeSurface(canvas);
    update(true);
    el('source').focus();
    message(dirty ? 'Unsaved assembly · save before quitting' : 'Export uses the assembly copy.');
  }
  return {
    open,
    combine(base: Project, section: Project) {
      if (busy || panel.open) {
        return;
      }
      replace(fromBase(base));
      open();
      attach(structuredClone(section));
      list.focus();
      message('Combined copies · Ctrl + Z detaches the section · Save assembly to keep it');
    },
  };
}

import { systems, specials } from './systems';
import { loadout } from './wings.ts';

import { drawMods } from './mod-ui';
import { compareVariants } from './variant-compare';
import { catalog } from './wing-catalog';
import { loadout, wingLabel } from './wings';
import type { Project } from './core';
import { diagnostics } from './firing-ui';
import { inspectInventory } from './inventory-ui';
import { equipment } from './equipment';
import { initial, editable, issue, fits, reviewFits, type Variants, fittedWings } from './loadouts';
import { openGameBrowser } from './game-browser';
import { limitFor } from './statistics';
export function openLoadouts(p: Project, apply: (v: Variants) => void, mods = false, view?: string) {
  const d = document.createElement('dialog');
  d.id = 'loadoutEditor';
  d.setAttribute('aria-labelledby', 'loTitle');
  d.innerHTML = `<header><div><small id="loHull"></small><h2 id="loTitle">Loadouts</h2></div><button id="loCompare">Compare…</button><button id="loStock">Browse stock variants…</button></header>
 <section class="loRow"><label>Flight variant<select id="loList"></select></label><button id="loCopy">Duplicate</button><button id="loRemove">Remove</button></section>
 <div class="loBody">
 <section class="loRow"><label>Name<input maxlength="36" id="loName"></label><label title="Ordnance points shared by all variants">OP budget<select id="loBudget"><option value="auto">Auto</option><option value="fixed">Fixed</option></select></label><label id="loLimitLabel" hidden>Limit<input type="number" id="loLimit" min="0" max="9999"></label><label>Vents<input type="number" min="0" max="${limitFor(p)}" id="loVents"></label><label>Capacitors<input type="number" min="0" max="${limitFor(p)}" id="loCaps"></label></section>
 <details id="loMods"><summary>Hull modifications</summary><div id="loModBody"></div></details>
 <h3>Fittings <button id="loFire">Firing diagnostics…</button></h3><div id="loSlots"></div>
 <div id="loWings"></div><h3>Groups</h3><div id="loGroups"></div>
 <p class="hint"><button id="loInventory">Inspect equipment…</button> <span id="loCatalog">Checking game files…</span> · Exact size only. Empty groups are skipped.</p></div>
 <div id="loStatus" role="status"></div><footer><span>Ship assembly exports all variants. The selected one flies first.</span><button id="loCancel">Cancel</button><button class="primary" id="loApply">Apply</button></footer>`;
  document.body.append(d);
  const get = <T extends HTMLElement = HTMLElement>(id: string) => d.querySelector<T>('#lo' + id)!;
  const v = initial(p),
    slots = editable(p),
    list = get<HTMLSelectElement>('List');
  const a = () => v.entries[v.active];
  let available = new Set(Object.keys(equipment));
  get('Fire').onclick = () => diagnostics(p, a());
  get('Inventory').onclick = () => inspectInventory(d, available);
  const deck = loadout(p);
  const budget = get<HTMLSelectElement>('Budget'),
    limit = get<HTMLInputElement>('Limit');
  budget.value = v.budget === undefined ? 'auto' : 'fixed';
  limit.value = String(v.budget ?? Math.max(...v.entries.map((x) => reviewFits(p, x).op)));
  get('LimitLabel').hidden = v.budget === undefined;
  budget.onchange = () => {
    get('LimitLabel').hidden = budget.value === 'auto';
    if (budget.value === 'auto') {
      delete v.budget;
    } else {
      limit.value = String(Math.max(...v.entries.map((x) => reviewFits(p, x).op)));
      v.budget = limit.valueAsNumber;
    }
    status();
  };
  limit.oninput = () => {
    v.budget = limit.valueAsNumber;
    status();
  };
  get('Compare').onclick = () => compareVariants(p, v);
  get('Hull').textContent = 'SHIPDATA   /   ' + p.hull.hullName;
  const field = (id: string) => get<HTMLInputElement>(id);
  const supported = (id: string, item: string) => slots.some((s) => s.id === id && fits(s, item));
  function status() {
    const missing = v.entries.find((x) => x.fits.some((f) => !available.has(f.item)));
    const error =
        issue(p, v) || (missing ? missing.name + ' · Replace unavailable fittings.' : undefined),
      r = reviewFits(p, a());
    get<HTMLButtonElement>('Apply').disabled = !!error;
    get('Status').classList.toggle('bad', !!error);
    get('Status').textContent =
      error ||
      r.op +
        ' OP used · ' +
        (v.budget === undefined
          ? Math.max(...v.entries.map((x) => reviewFits(p, x).op)) + ' OP auto budget'
          : v.budget - r.op + ' OP left') +
        (p.systemId === 'lidararray'
          ? '   /   ' +
            (r.eligible ? 'Lidar eligible · ' + r.eligible : 'No fitting benefits from Lidar Array')
          : '');
    list.options[v.active].textContent = a().name || 'Untitled';
  }
  function render() {
    get<HTMLButtonElement>('Compare').disabled = false;
    list.replaceChildren(...v.entries.map((x, i) => new Option(x.name, String(i))));
    list.value = String(v.active);
    get<HTMLButtonElement>('Remove').disabled = v.entries.length === 1;
    get<HTMLButtonElement>('Copy').disabled = v.entries.length >= 6;
    field('Name').value = a().name;
    field('Vents').value = String(a().vents);
    field('Caps').value = String(a().capacitors);
    drawMods(get('ModBody'), p, v, a(), status);
    const box = get('Slots');
    box.replaceChildren();
    if (!slots.length) {
      box.textContent = 'No editable mounts. Add a mount on the canvas first.';
    }
    for (const s of slots) {
      const row = document.createElement('div'),
        desc = document.createElement('label');
      const select = document.createElement('select'),
        group = document.createElement('select');
      select.dataset.fit = s.id;
      select.setAttribute('aria-label', 'Fitting ' + s.id);
      group.setAttribute('aria-label', 'Group ' + s.id);
      const f = a().fits.find((x) => x.slot === s.id);
      desc.textContent = s.id + ' · ' + s.size.toLowerCase() + ' ' + s.type.toLowerCase();
      desc.title = s.mount;
      desc.htmlFor = select.id = 'loFit' + box.children.length;
      select.add(new Option('Empty', ''));
      for (const [key, e] of Object.entries(equipment)) {
        if (available.has(key) && fits(s, key)) {
          select.add(new Option(e.name + ' · ' + e.op + ' OP', key));
        }
      }
      if (f && (!supported(s.id, f.item) || !available.has(f.item))) {
        select.add(new Option('Incompatible · ' + f.item, f.item));
      }
      select.value = f?.item ?? '';
      a().groups.forEach((_, i) => group.add(new Option('Group ' + (i + 1), String(i))));
      group.value = String(f?.group ?? 0);
      group.disabled = !f;
      select.onchange = group.onchange = () => {
        a().fits = a().fits.filter((x) => x.slot !== s.id);
        if (select.value) {
          a().fits.push({ slot: s.id, item: select.value, group: Number(group.value) });
        }
        group.disabled = !select.value;
        status();
      };
      row.append(desc, select, group);
      box.append(row);
    }
    for (const f of a().fits.filter((fit) => !slots.some((s) => s.id === fit.slot))) {
      const b = document.createElement('button');
      b.textContent = 'Remove missing slot · ' + f.slot;
      b.onclick = () => {
        a().fits = a().fits.filter((x) => x !== f);
        render();
      };
      box.append(b);
    }
    const wings = get('Wings');
    wings.replaceChildren();
    if (deck.capacity || a().wings) {
      const heading = document.createElement('h3');
      heading.textContent = 'Fighter wings';
      wings.append(heading);
      if (deck.fixed.length) {
        const builtInSummary = document.createElement('p');
        builtInSummary.textContent = 'Built-in · ' + deck.fixed.map(wingLabel).join(', ');
        wings.append(builtInSummary);
      }
      const choices = fittedWings(p, a());
      deck.fitted.forEach((_, i) => {
        const label = document.createElement('label'),
          select = document.createElement('select');
        select.id = 'loWing' + i;
        label.append('Wing slot ' + (deck.fixed.length + i + 1), select);
        select.add(new Option('Empty', ''));
        for (const [id, w] of Object.entries(catalog)) {
          select.add(new Option(wingLabel(id) + ' · ' + w.num + ' craft · ' + w.op + ' OP', id));
        }
        select.value = choices[i] ?? '';
        select.onchange = () => {
          const currentWings = fittedWings(p, a());
          const next = deck.fitted.map((_wing, wingIndex) => currentWings[wingIndex] ?? '');
          next[i] = select.value;
          a().wings = next;
          status();
          reset.hidden = false;
        };
        wings.append(label);
      });
      const reset = document.createElement('button');
      reset.textContent = 'Use deck defaults';
      reset.hidden = !a().wings;
      reset.onclick = () => {
        delete a().wings;
        render();
      };
      wings.append(reset);
    }
    const groups = get('Groups');
    groups.replaceChildren();
    a().groups.forEach((g, i) => {
      const row = document.createElement('div'),
        mode = document.createElement('select'),
        label = document.createElement('label'),
        auto = document.createElement('input');
      mode.add(new Option('Linked', 'LINKED'));
      mode.add(new Option('Alternating', 'ALTERNATING'));
      mode.setAttribute('aria-label', 'Mode ' + (i + 1));
      mode.value = g.mode;
      mode.onchange = () => {
        g.mode = mode.value as typeof g.mode;
      };
      auto.type = 'checkbox';
      auto.checked = g.auto;
      auto.onchange = () => {
        g.auto = auto.checked;
      };
      auto.setAttribute('aria-label', 'Autofire ' + (i + 1));
      label.append(auto, ' Auto');
      row.append('Group ' + (i + 1), mode, label);
      groups.append(row);
    });
    status();
  }
  list.onchange = () => {
    v.active = Number(list.value);
    render();
  };
  field('Name').oninput = () => {
    a().name = field('Name').value;
    status();
  };
  for (const [id, k] of [
    ['Vents', 'vents'],
    ['Caps', 'capacitors'],
  ] as const) {
    field(id).oninput = () => {
      a()[k] = field(id).valueAsNumber;
      status();
    };
  }
  get('Copy').onclick = () => {
    const copy = structuredClone(a());
    let n = v.entries.length + 1;
    do {
      copy.name = 'Variant ' + n++;
    } while (v.entries.some((x) => x.name.trim().toLowerCase() === copy.name.toLowerCase()));
    v.entries.push(copy);
    v.active = v.entries.length - 1;
    render();
    field('Name').select();
  };
  get('Remove').onclick = () => {
    v.entries.splice(v.active, 1);
    v.active = Math.min(v.active, v.entries.length - 1);
    render();
    list.focus();
  };
  get('Stock').onclick = () => openGameBrowser(p.hull.hullId, true);
  get('Cancel').onclick = () => d.close();
  get('Apply').onclick = () => {
    if (issue(p, v)) {
      return;
    }
    d.close();
    if (JSON.stringify(p.variants) !== JSON.stringify(v)) {
      apply(v);
    }
  };
  d.onclose = () => d.remove();
  render();
  d.showModal();
  list.focus();
  if (view === 'firingCheck') {
    get('Fire').click();
  }
  if (mods) {
    get<HTMLDetailsElement>('Mods').open = true;
    get('Mods').querySelector('summary')!.focus();
  }
  const offline = () =>
    (get('Catalog').textContent = available.size + ' bundled items · game files unverified');
  const scan = window.desktop?.equipmentIndex?.();
  if (!scan) {
    offline();
    if (view === 'inventoryCheck') {
      get('Inventory').click();
    }
  } else {
    scan
      .then((ids) => {
        if (!d.open) {
          return;
        }
        if (!ids) {
          offline();
          return;
        }
        available = new Set(ids);
        get('Catalog').textContent = ids.length + ' stock items checked';
        if (ids.length !== Object.keys(equipment).length) {
          render();
        } else {
          status();
        }
      })
      .catch(offline)
      .finally(() => {
        if (view === 'inventoryCheck' && d.open) {
          get('Inventory').click();
        }
      });
  }
}

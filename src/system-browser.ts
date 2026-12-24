type Values = Record<string, string>;
export type Entry = {
  name: string;
  id: string;
  type: string;
  tags: string;
  slot: string;
  summary: string;
  note: string;
  issues: string[];
  files: string[];
  ships: string[];
  facts: Values;
  behavior: Values;
};
const labels: Values = {
  regen: 'Recharge / sec',
  down: 'Wind-down (s)',
  cooldown: 'Cooldown (s)',
  'charge up': 'Charge up (s)',
  active: 'Active (s)',
  'flux/use': 'Flux per use',
  'f/u (base cap)': 'Fraction of capacity per use',
  'f/s (base cap)': 'Capacity fraction per second',
  'f/s (base rate)': 'Dissipation fraction per second',
  'f/u (base rate)': 'Dissipation fraction per use',
};
const label = (s: string) =>
  Object.hasOwn(labels, s)
    ? labels[s]
    : s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (v) => v.toUpperCase());
const status = (r: Entry) =>
  r.issues.length
    ? 'Check files'
    : !r.slot
      ? 'Inspect only'
      : r.id === 'lidararray'
        ? 'Needs dishes'
        : r.id === 'canister_flak'
          ? 'Needs emitters'
          : r.id === 'phasecloak'
            ? 'Requires sprite'
            : 'Available';
export function inspectSystems(initial = '', choose?: (entry: Entry) => void) {
  const d = document.createElement('dialog');
  d.id = 'sysLibrary';
  d.setAttribute('aria-labelledby', 'libTitle');
  d.innerHTML = `<div class="libHead"><div><small>SHIPDATA &nbsp; / &nbsp; CORE GAME</small><h2 id="libTitle">System compatibility</h2></div>
 <button id="libFolder">Choose installation…</button><button id="libClose">Close</button></div>
 <div class="libBody"><section><input id="libQuery" type="search" aria-label="Search ship systems" placeholder="Search name, ID, ship or behavior">
 <select id="libFilter" aria-label="Compatibility"><option value="">All systems</option><option>Available</option><option>Requires sprite</option><option>Needs emitters</option><option>Inspect only</option><option>Check files</option></select>
 <p id="libCount" role="status"></p><div id="libItems"></div></section><article tabindex="0" aria-label="System details"></article></div>`;
  document.body.append(d);
  const get = <T extends HTMLElement = HTMLElement>(s: string) => d.querySelector<T>(s)!;
  const query = get<HTMLInputElement>('input'),
    filter = get<HTMLSelectElement>('select'),
    info = get('article'),
    items = get('#libItems'),
    count = get('#libCount');
  const add = (root: HTMLElement, tag: string, text: string) => {
    const a = document.createElement(tag);
    a.textContent = text;
    root.append(a);
    return a;
  };
  let rows: Entry[] = [],
    current = initial;
  function show(r: Entry) {
    current = r.id;
    info.replaceChildren();
    info.scrollTop = 0;
    for (const b of items.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.id === current));
    }
    add(info, 'small', status(r) + '  /  ' + (r.slot || r.type));
    add(info, 'h2', r.name);
    add(info, 'code', r.id);
    add(info, 'p', r.summary);
    const metrics = add(info, 'div', '');
    metrics.className = 'metrics';
    for (const [key, title, unit] of [
      ['max uses', 'Charges', ''],
      ['active', 'Active', ' s'],
      ['cooldown', 'Cooldown', ' s'],
      ['regen', 'Recharge', ' /s'],
      ['charge up', 'Charge up', ' s'],
    ]) {
      const value = r.facts[key];
      if (value) {
        const box = add(metrics, 'div', '');
        add(box, 'small', title);
        add(
          box,
          'strong',
          key === 'regen' && Number(value) > 0
            ? Number((1 / Number(value)).toFixed(2)) + ' s / charge'
            : value + unit,
        );
      }
    }
    add(
      info,
      'p',
      r.issues.length ? r.issues.join(' · ') + '. Check the game installation before export.' : r.note,
    ).className = 'libNote';
    if (choose && r.slot && !r.issues.length) {
      const use = add(
        info,
        'button',
        r.id === 'canister_flak' ? 'Use as ship system' : 'Select ' + r.name,
      );
      use.className = 'primary';
      use.onclick = () => {
        d.close();
        choose(r);
      };
      if (r.id === 'canister_flak') {
        const defense = add(info, 'button', 'Use as defense');
        defense.onclick = () => {
          d.close();
          choose({ ...r, slot: 'Defense' });
        };
      }
    }
    function group(title: string, values: Values) {
      if (!Object.keys(values).length) {
        return;
      }
      const section = add(info, 'details', '');
      add(section, 'summary', title);
      const dl = add(section, 'dl', '');
      for (const [key, v] of Object.entries(values)) {
        add(dl, 'dt', label(key));
        add(dl, 'dd', v === 'TRUE' ? 'Yes' : v);
      }
    }
    group('Activation, flux & restrictions', r.facts);
    group('Files & implementation', {
      ...Object.fromEntries(r.files.map((v, i) => ['File ' + (i + 1), v])),
      ...r.behavior,
    });
    group('Stock hulls', { Examples: r.ships.join(', ') || 'No hull references found.' });
    add(
      info,
      'p',
      'Base values from the selected game folder. Scripts and hull settings can change these values. Script references are shown without running them.',
    ).className = 'libFoot';
  }
  function render() {
    const words = query.value.trim().toLowerCase().split(/\s+/);
    const matches = rows.filter(
      (r) =>
        (!filter.value || status(r) === filter.value) &&
        words.every((w) =>
          [r.name, r.id, r.type, r.summary, r.tags, ...r.ships].join(' ').toLowerCase().includes(w),
        ),
    );
    count.textContent = matches.length + ' of ' + rows.length + ' systems';
    items.replaceChildren();
    info.replaceChildren();
    for (const r of matches) {
      const b = add(items, 'button', r.name);
      b.dataset.id = r.id;
      add(b, 'small', status(r));
      b.onclick = () => show(r);
    }
    if (matches.length) {
      show(
        matches.find(
          (r) =>
            r.name.toLowerCase() === query.value.trim().toLowerCase() ||
            r.id === query.value.trim().toLowerCase(),
        ) ||
          matches.find((r) => r.id === current) ||
          matches[0],
      );
      items.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
    } else {
      info.textContent = 'Try a different search or clear the compatibility filter.';
    }
  }
  async function load(pick = false) {
    const btn = get<HTMLButtonElement>('#libFolder');
    btn.disabled = true;
    count.textContent = 'Reading game files…';
    try {
      if (pick) {
        await window.desktop!.chooseStarsectorLocation();
      }
      const data = await window.desktop!.systemIndex();
      if (!d.open) {
        return;
      }
      rows = data || [];
      render();
      if (!data) {
        info.textContent =
          'Choose your Starsector installation folder to inspect its systems. Your project stays unchanged.';
      }
      query.focus();
    } catch {
      items.replaceChildren();
      rows = [];
      count.textContent = 'Cannot read system data';
      info.textContent = 'Check your installation folder and ship_systems.csv.';
    } finally {
      btn.disabled = false;
    }
  }
  get('#libClose').onclick = () => d.close();
  get('#libFolder').onclick = () => load(true);
  query.oninput = filter.onchange = render;
  query.onkeydown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items.querySelector('button')?.focus();
    }
  };
  d.onclose = () => d.remove();
  d.showModal();
  query.focus();
  void load();
}

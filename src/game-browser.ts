import { inspectSystems } from './system-browser';
import { showInspection } from './inspection';
const types = { hull: 'Hulls', skin: 'Skins', variant: 'Variants', wing: 'Fighter wings' };
type Kind = keyof typeof types;
type RecordView = {
  key: string;
  kind: Kind;
  id: string;
  name: string;
  file: string;
  fields: Record<string, string | number>;
  issues: string[];
  links: { key: string; role: string; count: number }[];
};
export type GameIndex = { serial: number; installation: string; rows: RecordView[]; notes: string[] };
type Place = { key: string; kind: Kind; query: string };
const button = (text: string, go: () => void) => {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = go;
  return b;
};
export function openGameBrowser(hullId = '', variants = false) {
  const api = window.desktop;
  if (document.querySelector('#gameData')) {
    return;
  }
  const d = document.createElement('dialog');
  d.id = 'gameData';
  d.setAttribute('aria-labelledby', 'gbTitle');
  d.innerHTML = `<header><div><small>SHIPDATA &nbsp; / &nbsp; GAME BROWSER</small><h2 id="gbTitle">Starsector</h2></div>
 <button id="gbSystems">Systems…</button><button id="gbRefresh">Refresh</button><button id="gbChoose">Choose installation…</button><button id="gbClose">Close</button></header>
 <nav aria-label="Record type"></nav>
 <div class="gbGrid"><section><input type="search" aria-label="Search current category" placeholder="Search name or ID…" autocomplete="off">
 <div role="status" id="gbStatus"></div><div id="gbList" role="group" aria-label="Results"></div></section>
 <article><div class="gbTools"><button id="gbBack">← Back</button><button id="gbInspect" hidden></button><button id="gbRaw">View data</button></div>
 <div id="gbView" tabindex="0"></div></article></div>
 <footer><span id="gbSource"></span><button id="gbNotes" hidden></button><span>Read only</span></footer>`;
  document.body.append(d);
  const q = <T extends HTMLElement = HTMLElement>(s: string) => d.querySelector<T>(s)!;
  const search = q<HTMLInputElement>('input'),
    list = q('#gbList'),
    status = q('#gbStatus'),
    view = q('#gbView');
  const back = q<HTMLButtonElement>('#gbBack'),
    raw = q<HTMLButtonElement>('#gbRaw'),
    notes = q<HTMLButtonElement>('#gbNotes');
  const inspect = q<HTMLButtonElement>('#gbInspect');
  let review: Kind | undefined;
  inspect.onclick = () => {
    const r = byKey.get(current);
    if (r) {
      review = review ? undefined : r.kind;
      source = false;
      show(r);
    }
  };
  q('#gbSystems').onclick = () => inspectSystems();
  const refresh = q<HTMLButtonElement>('#gbRefresh'),
    choose = q<HTMLButtonElement>('#gbChoose');
  const history: Place[] = [],
    byKey = new Map<string, RecordView>();
  let data: GameIndex | null = null,
    kind: Kind = variants ? 'variant' : 'hull',
    current = '',
    request = 0,
    source = false,
    busy = false;
  const add = (parent: HTMLElement, tag: string, text: string, cls = '') => {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    parent.append(e);
    return e;
  };
  function show(r: RecordView) {
    const ticket = ++request;
    status.textContent = status.textContent!.split(' · ')[0];
    current = r.key;
    back.disabled = !history.length;
    raw.disabled = false;
    if (review !== r.kind || source) {
      review = undefined;
    }
    inspect.hidden = r.kind !== 'skin' && r.kind !== 'hull';
    inspect.textContent = review
      ? 'Overview'
      : r.kind === 'skin'
        ? 'Compare with base'
        : 'Check compatibility';
    inspect.setAttribute('aria-pressed', String(!!review));
    raw.textContent = source ? 'Overview' : 'View data';
    view.replaceChildren();
    view.scrollTop = 0;
    if (review) {
      add(view, 'p', 'Checking source…');
      api!
        .gameDetail(data!.serial, r.key, true)
        .then((detail) => {
          if (ticket !== request || !d.open) {
            return;
          }
          view.replaceChildren();
          showInspection(view, detail);
          status.textContent =
            status.textContent!.split(' · ')[0] +
            ' · ' +
            (detail.problem
              ? 'Check unavailable'
              : detail.inspection?.issues.length
                ? 'Import blocked'
                : detail.inspection
                  ? 'Layout checked'
                  : 'Comparison ready');
          for (const issue of r.issues) {
            add(view, 'p', issue, 'gbWarning');
          }
        })
        .catch(() => {
          if (ticket === request) {
            view.textContent = 'Inspection unavailable. Refresh to try again.';
          }
        });
      return;
    }
    const head = add(view, 'div', '', 'gbIdentity');
    const meta = add(head, 'div', '');
    add(meta, 'small', r.kind === 'wing' ? 'FIGHTER WING' : r.kind.toUpperCase());
    add(meta, 'h2', r.name);
    add(meta, 'code', r.id);
    const img = document.createElement('img');
    img.alt = '';
    img.hidden = true;
    head.append(img);
    for (const issue of r.issues) {
      add(view, 'p', issue, 'gbWarning');
    }
    const path = add(view, 'div', r.file, 'gbPath');
    path.title = r.file;
    let pre: HTMLElement | undefined;
    if (source) {
      pre = add(view, 'pre', 'Reading data…');
    } else {
      const grid = add(view, 'dl', '', 'gbStats');
      for (const [k, v] of Object.entries(r.fields)) {
        const cell = add(grid, 'div', '');
        add(cell, 'dt', k);
        add(cell, 'dd', String(v === '' || v === null || v === undefined ? '—' : v));
      }
      if (r.kind === 'skin') {
        add(view, 'p', 'Skin values show overrides. Follow Base hull for the original design.');
      }
      if (r.links.length) {
        add(view, 'h3', 'Connections');
      }
      const group = add(view, 'div', '', 'gbLinks');
      for (const link of r.links) {
        const target = byKey.get(link.key)!;
        const b = button('', () => {
          if (history.length >= 80) {
            history.shift();
          }
          history.push({ key: current, kind, query: search.value });
          kind = target.kind;
          search.value = '';
          source = false;
          render(target.key);
          view.focus();
        });
        add(b, 'small', link.role);
        add(b, 'span', target.name + (link.count > 1 ? ' × ' + link.count : ''));
        add(b, 'span', '→');
        b.dataset.key = link.key;
        b.title = target.file + ' · ' + target.id;
        if (target.issues.length) {
          add(b, 'code', target.file.split('/').pop()!);
        } else if (
          r.links.some((other) => other.key !== link.key && byKey.get(other.key)?.name === target.name)
        ) {
          add(b, 'code', target.id);
        }
        group.append(b);
      }
    }
    api!
      .gameDetail(data!.serial, r.key)
      .then((detail) => {
        if (ticket !== request || !d.open) {
          return;
        }
        if (detail.image) {
          img.src = detail.image;
          img.hidden = false;
        } else {
          add(head, 'small', 'No preview');
        }
        if (pre) {
          pre.textContent = detail.raw;
        } else if (r.kind === 'variant') {
          const a = JSON.parse(detail.raw);
          add(view, 'h3', 'Loadout · stock reference');
          for (const [i, g] of (a.weaponGroups ?? []).entries()) {
            add(view, 'small', 'Group ' + (i + 1) + ' · ' + g.mode + (g.autofire ? ' · Auto' : ''));
            add(
              view,
              'p',
              Object.entries(g.weapons ?? {})
                .map(([id, item]) => id + ' → ' + item)
                .join('   /   ') || 'Empty',
            );
          }
          add(view, 'p', 'Hull mods · ' + (a.hullMods?.join(', ') || 'None'));
        }
      })
      .catch(() => {
        if (ticket === request) {
          if (pre) {
            pre.remove();
          }
          add(view, 'p', 'Details unavailable. Refresh to try again.', 'gbWarning');
        }
      });
  }
  function render(prefer = '', focus = false) {
    if (!data) {
      return;
    }
    const tokens = search.value.toLowerCase().trim().split(/\s+/);
    const rows = data.rows.filter((r) => {
      if (r.kind !== kind) {
        return false;
      }
      const words = [r.name, r.id, r.file, ...Object.values(r.fields)].join(' ').toLowerCase();
      return tokens.every((t) => words.includes(t));
    });
    const chosen = rows.find((r) => r.key === prefer) ?? rows[0];
    for (const b of q('nav').querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.kind === kind));
    }
    status.textContent = rows.length + ' ' + (rows.length === 1 ? 'result' : 'results');
    list.replaceChildren();
    back.disabled = !history.length;
    if (!chosen) {
      inspect.hidden = true;
      ++request;
      current = '';
      view.textContent = 'No matches. Try a shorter name or another category.';
      raw.disabled = true;
      return;
    }
    const fragment = document.createDocumentFragment();
    let selected!: HTMLButtonElement;
    for (const r of rows) {
      const b = button('', () => {
        const old = list.querySelector<HTMLButtonElement>('[aria-current=true]');
        if (old) {
          old.tabIndex = -1;
          old.setAttribute('aria-current', 'false');
        }
        b.tabIndex = 0;
        b.setAttribute('aria-current', 'true');
        b.focus();
        source = false;
        show(r);
      });
      b.dataset.key = r.key;
      b.tabIndex = r === chosen ? 0 : -1;
      b.setAttribute('aria-current', String(r === chosen));
      add(b, 'span', r.name);
      add(b, 'code', r.issues.length ? r.file.split('/').pop()! : r.id);
      if (r === chosen) {
        selected = b;
      }
      fragment.append(b);
    }
    list.append(fragment);
    show(chosen);
    if (focus) {
      selected.focus({ preventScroll: true });
    }
    list.scrollTop = Math.max(0, selected.offsetTop - list.clientHeight / 2);
  }
  list.onkeydown = (e) => {
    const b = list.querySelector('button[aria-current=true]')!;
    const target =
      e.key === 'ArrowDown'
        ? b.nextElementSibling
        : e.key === 'ArrowUp'
          ? b.previousElementSibling
          : e.key === 'Home'
            ? list.firstElementChild
            : e.key === 'End'
              ? list.lastElementChild
              : null;
    if (target instanceof HTMLButtonElement) {
      e.preventDefault();
      target.click();
    }
  };
  search.oninput = () => {
    source = false;
    render();
  };
  search.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      list.querySelector<HTMLButtonElement>('[aria-current=true]')?.focus();
    }
  };
  back.onclick = () => {
    const old = history.pop();
    if (old) {
      kind = old.kind;
      search.value = old.query;
      source = false;
      render(old.key, true);
    }
  };
  raw.onclick = () => {
    source = !source;
    show(byKey.get(current)!);
  };
  d.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      d.close();
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      search.focus();
      search.select();
    }
  });
  q('#gbClose').onclick = () => d.close();
  d.onclose = () => {
    request++;
    d.remove();
  };
  async function load(pick = false) {
    if (busy || !api) {
      return;
    }
    busy = true;
    refresh.disabled = choose.disabled = true;
    try {
      if (pick && !(await api.chooseStarsectorLocation())) {
        return;
      }
      if (!d.open) {
        return;
      }
      inspect.hidden = true;
      ++request;
      status.textContent = 'Reading game files…';
      search.disabled = true;
      back.disabled = raw.disabled = true;
      notes.hidden = true;
      q('#gbSource').textContent = '';
      q('nav').replaceChildren();
      list.replaceChildren();
      view.replaceChildren();
      const previous = current;
      history.length = 0;
      byKey.clear();
      data = null;
      data = await api.gameIndex();
      if (!d.open) {
        return;
      }
      if (!data) {
        status.textContent = 'No installation selected';
        view.textContent = 'Choose your Starsector installation folder to browse game data.';
        return;
      }
      for (const row of data.rows) {
        byKey.set(row.key, row);
      }
      for (const k of Object.keys(types) as Kind[]) {
        const b = button(types[k] + '  ' + data.rows.filter((r) => r.kind === k).length, () => {
          kind = k;
          source = false;
          history.length = 0;
          search.value = '';
          render();
          search.focus();
        });
        b.dataset.kind = k;
        q('nav').append(b);
      }
      const loc = q('#gbSource');
      loc.textContent = data.installation;
      loc.title = data.installation;
      notes.hidden = !data.notes.length;
      notes.textContent = data.notes.length + ' notices';
      notes.onclick = () => {
        inspect.hidden = true;
        ++request;
        view.replaceChildren();
        add(view, 'h3', 'Index notices');
        for (const n of data!.notes) {
          add(view, 'p', n);
        }
        view.append(button('Return to results', () => render(current, true)));
        view.focus();
        raw.disabled = true;
      };
      search.disabled = false;
      render(previous || 'hull/' + hullId);
      search.focus();
    } catch (e) {
      status.textContent = 'Unable to load game data.';
      if (!data) {
        view.textContent = String(e);
      } else {
        add(view, 'p', String(e), 'gbWarning');
      }
    } finally {
      busy = false;
      refresh.disabled = choose.disabled = false;
    }
  }
  choose.onclick = () => load(true);
  refresh.onclick = () => load();
  d.showModal();
  void load();
}

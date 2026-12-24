import { removeWhenClosed } from './dialog-lifetime';
import type { Project } from './core';
import { checkDesign } from './navigation';
import { showData } from './raw';
import { openGameBrowser } from './game-browser';
export function browse(docs: Project[], active: number, open: (i: number) => void, library: () => void) {
  const d = document.createElement('dialog');
  document.querySelectorAll('dialog#catalog:not([open])').forEach((old) => old.remove());
  d.id = 'catalog';
  d.setAttribute('aria-labelledby', 'dbTitle');
  d.innerHTML = `<div class="comparisonHeader"><h2 id="dbTitle">Ship data · open designs</h2><button>Close</button></div>
 <label>Filter by name, ID, class or sprite path<input type="search" autofocus></label>
 <div class="dbGrid"><section></section><article></article></div>
 <button id="stockLink">Browse game data…</button> <button id="libraryLink">Import game or mod files…</button>`;
  const search = d.querySelector('input')!,
    list = d.querySelector('section')!,
    preview = d.querySelector('article')!;
  const rows = docs.map((p, i) => ({ i, h: p.hull, p, checks: checkDesign(p) }));
  function update(selected: number) {
    list.replaceChildren();
    preview.replaceChildren();
    const matches = rows.filter(({ h }) =>
      [h.hullName, h.hullId, h.hullSize, h.spriteName]
        .join(' ')
        .toLowerCase()
        .includes(search.value.trim().toLowerCase()),
    );
    if (!matches.length) {
      list.textContent = 'No matching designs.';
      return;
    }
    const choice = matches.find((r) => r.i === selected) ?? matches[0];
    for (const { i, h, checks } of matches) {
      const b = document.createElement('button');
      b.textContent =
        i +
        1 +
        ' · ' +
        h.hullName +
        (i === active ? ' · Active' : '') +
        (checks.errors.length ? ' ×' : checks.warnings.length ? ' ⚠' : '');
      b.setAttribute('aria-pressed', String(i === choice.i));
      b.onclick = () => {
        update(i);
        list.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
      };
      list.append(b);
    }
    const { p, i, h, checks } = choice,
      img = new Image();
    img.src = p.image;
    img.alt = h.hullName;
    const desc = document.createElement('p');
    desc.textContent = [
      h.hullId,
      h.hullSize + ' · ' + h.width.toFixed(1) + ' × ' + h.height.toFixed(1),
      h.spriteName,
      checks.errors.length + ' errors · ' + checks.warnings.length + ' warnings',
    ].join('\n');
    const raw = document.createElement('button');
    raw.textContent = 'Hull data';
    raw.onclick = () => showData(p);
    const edit = document.createElement('button');
    edit.textContent = 'Go to design';
    edit.onclick = () => {
      d.close();
      open(i);
    };
    preview.append(img, desc, raw, edit);
  }
  d.querySelector<HTMLButtonElement>('#stockLink')!.onclick = () =>
    openGameBrowser(docs[active]?.hull.hullId);
  search.oninput = () => update(active);
  d.querySelector('button')!.onclick = () => d.close();
  d.querySelector<HTMLButtonElement>('#libraryLink')!.onclick = () => {
    d.close();
    library();
  };
  removeWhenClosed(d);
  document.body.append(d);
  update(active);
  d.showModal();
}

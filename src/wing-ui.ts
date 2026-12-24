import { assign, loadout, known, wingLabel } from './wings.ts';
import { catalog } from './wing-catalog.ts';
import type { Project } from './core.ts';

export function wingControls(
  box: HTMLDialogElement,
  current: () => Project,
  change: (f: () => void) => void,
) {
  const rows = box.querySelector<HTMLElement>('#dk-slots')!;
  const count = box.querySelector<HTMLSelectElement>('#dk-count')!;
  const fixed = box.querySelector<HTMLSelectElement>('#dk-fixed')!;
  const note = box.querySelector<HTMLElement>('#dk-wing-note')!;
  count.onchange = () =>
    change(() => {
      const a = loadout(current()),
        n = Number(count.value);
      assign(
        current(),
        Array.from({ length: n }, (_, i) => a.slots[i] ?? ''),
        Math.min(n, a.fixed.length),
      );
    });
  fixed.onchange = () => change(() => assign(current(), loadout(current()).slots, Number(fixed.value)));
  function create(i: number) {
    const label = document.createElement('label'),
      name = document.createElement('span'),
      field = document.createElement('select');
    field.id = 'dk-wing-' + i;
    field.add(new Option('Empty', ''));
    for (const role of new Set(Object.values(catalog).map((w) => w.role))) {
      const group = document.createElement('optgroup');
      group.label = role;
      for (const [id, w] of Object.entries(catalog)) {
        if (w.role === role) {
          group.append(new Option(wingLabel(id) + ' · ' + w.num + ' craft', id));
        }
      }
      field.append(group);
    }
    field.onchange = () =>
      change(() => {
        const a = loadout(current());
        a.slots[i] = field.value;
        assign(current(), a.slots, a.fixed.length);
      });
    label.append(name, field);
    rows.append(label);
  }
  return () => {
    const a = loadout(current());
    count.value = String(a.capacity);
    fixed.replaceChildren(
      ...Array.from({ length: a.capacity + 1 }, (_, i) => new Option(String(i), String(i))),
    );
    fixed.value = String(a.fixed.length);
    fixed.disabled = !a.capacity;
    while (rows.childElementCount > a.capacity) {
      rows.lastElementChild!.remove();
    }
    a.slots.forEach((id, i) => {
      if (!rows.children[i]) {
        create(i);
      }
      const row = rows.children[i],
        built = i < a.fixed.length,
        field = row.querySelector('select')!;
      row.querySelector('span')!.textContent = i + 1 + ' · ' + (built ? 'Built-in' : 'Fitted');
      row.classList.toggle('fixed', built);
      field.querySelector('[data-custom]')?.remove();
      if (id && !known(id)) {
        const option = new Option(wingLabel(id), id);
        option.dataset.custom = '1';
        field.add(option);
      }
      field.value = id;
    });
    note.textContent = a.slots.some((id) => id && !known(id))
      ? 'Imported wing · layout only. Choose stock wings for standalone export.'
      : a.capacity
        ? 'Built-ins stay with the hull. Loadouts can override fitted wings. Default cost · ' +
          a.op +
          ' OP.'
        : 'Set capacity to add wings. One bay can serve several wings.';
  };
}

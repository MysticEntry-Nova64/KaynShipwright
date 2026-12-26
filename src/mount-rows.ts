import { rowTransfer } from './row-transfer';
import { replaceList } from './row-batch';
import type { Project } from './core';

// Rows follow list positions. Resolve the current ID when activated.
export function mountRows(list: HTMLElement, select: (id: string) => void) {
  // Compare the actual display inputs. A document can change in place.
  // Never retain a project, slot object or detached DOM tree in this snapshot.
  let visible: { id: string; size: string; type: string; dish: boolean }[] = [];
  let previousSelection: string | undefined;
  let initialized = false;
  let deferred = false;
  let choices: string[] = [];
  const transfer = rowTransfer<HTMLButtonElement>();
  const rows: HTMLButtonElement[] = [];
  list.addEventListener('click', (e) => {
    const row =
      e.target instanceof Element ? e.target.closest<HTMLButtonElement>('button[data-mount-id]') : null;
    if (row && list.contains(row)) {
      select(row.dataset.mountId!);
    }
  });
  list.addEventListener('keydown', (e) => {
    if (!(e.target instanceof HTMLButtonElement) || !['ArrowUp', 'ArrowDown'].includes(e.key)) {
      return;
    }
    const focusableRows = rows.filter((row) => !row.hidden);
    const next = focusableRows.indexOf(e.target) + (e.key === 'ArrowUp' ? -1 : 1);
    e.preventDefault();
    focusableRows[next]?.focus();
  });
  return (slots: Project['hull']['weaponSlots'], selected: string, project?: Project, defer = false) => {
    const sameRows =
      initialized &&
      (defer || !deferred) &&
      visible.length === slots.length &&
      slots.every(({ id, size, type }, i) => {
        const prior = visible[i];
        return (
          prior.id === id &&
          prior.size === size &&
          prior.type === type &&
          prior.dish === (project?.hull.builtInWeapons?.[id] === 'lidardish')
        );
      });
    // Group sync owns temporary pressed states and restores them on reset.
    if (defer === deferred && sameRows && selected === previousSelection) {
      return false;
    }
    const former = previousSelection;
    previousSelection = selected;
    if (defer && !deferred) {
      transfer.clear();
      rows.length = 0;
      choices = [];
      list.replaceChildren();
    }
    deferred = defer;
    if (sameRows && !defer) {
      // Group sync owns temporary overrides. Only these two IDs change here.
      for (const id of [former, selected]) {
        const index = visible.findIndex((slot) => slot.id === id);
        if (index >= 0) {
          rows[index].classList.toggle('active', id === selected);
          rows[index].ariaPressed = String(id === selected);
        }
      }
      return false;
    }
    if (!sameRows) {
      visible = slots.map(({ id, size, type }) => ({
        id,
        size,
        type,
        dish: project?.hull.builtInWeapons?.[id] === 'lidardish',
      }));
    }
    let changed = !initialized;
    initialized = true;
    // The compact picker still needs change detection while the list is absent.
    if (defer) {
      return !sameRows;
    }
    const focused = list.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.mountId
      : undefined;
    if (rows.length !== slots.length) {
      changed = true;
      const retained = Math.min(rows.length, slots.length);
      transfer.offer(rows, retained);
      rows.length = retained;
      for (let index = retained; index < slots.length; index++) {
        const recycled = transfer.take(index);
        if (recycled) {
          if (recycled.hidden) {
            recycled.hidden = false;
          }
          recycled.removeAttribute('data-grouped');
          rows.push(recycled);
          continue;
        }
        const { id } = slots[index];
        const row = document.createElement('button');
        row.type = 'button';
        row.dataset.mountId = id;
        row.append(id, document.createElement('small'));
        rows.push(row);
      }
      if (slots.length > retained) {
        transfer.clear();
      }
      replaceList(list, rows, retained);
    }
    slots.forEach(({ id, size, type }, i) => {
      const row = rows[i],
        detail = row.lastElementChild!,
        label =
          project?.hull.builtInWeapons?.[id] === 'lidardish'
            ? 'Lidar dish'
            : type === 'SYSTEM'
              ? 'System emitter'
              : size + ' · ' + type;
      if (row.dataset.mountId !== id) {
        row.dataset.mountId = id;
        row.firstChild!.nodeValue = id;
        changed = true;
      }
      if (detail.textContent !== label) {
        detail.textContent = label;
        changed = true;
      }
      row.classList.toggle('active', id === selected);
      if (row.ariaPressed !== String(id === selected)) {
        row.ariaPressed = String(id === selected);
      }
    });
    if (changed && focused !== undefined) {
      (
        rows.find((row) => row.dataset.mountId === focused) ?? document.getElementById('mountSearch')
      )?.focus();
    }
    if (!changed) {
      changed = slots.some((slot, i) => choices[i] !== slot.size + ' ' + slot.type);
    }
    if (changed) {
      choices = slots.map((slot) => slot.size + ' ' + slot.type);
    }
    return changed;
  };
}

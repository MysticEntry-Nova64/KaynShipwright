import { setHidden, setDisabled } from './control-state';
import { setCaption } from './canvas-frame';
import { mountOptions } from './mount-options';
import type { Project } from './core';

interface ExportState {
  names: string[];
  mounts: number;
  issues: { kind: 'error' | 'warning'; text: string; open: () => void }[];
}
interface Host {
  selectMount: (id: string) => void;

  exportState: (scope: string) => ExportState;
}

/** One controller per window. The host owns editing, history, IO and export. */
export function installStudioUI(host: Host) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

  const focus = $<HTMLSelectElement>('focusMount');
  const updateOptions = mountOptions(focus);
  // The hidden picker only needs to expose the selected value.
  let expanded = false;
  function picker(project: Project, selected: string, changed = false) {
    const slots = project.hull.weaponSlots;
    const visible = document.body.dataset.layout === 'focus' && tool.value === 'weapons';
    if (visible !== expanded || changed || (!visible && focus.value !== selected)) {
      const current = !visible && selected ? slots.find((slot) => slot.id === selected) : undefined;
      updateOptions(visible ? slots : current ? [current] : []);
      expanded = visible;
    }
    if (selected) {
      focus.value = selected;
    } else {
      focus.selectedIndex = -1;
    }
    setDisabled(focus, !slots.length);
  }
  const search = $<HTMLInputElement>('mountSearch');
  const tool = $<HTMLSelectElement>('editTool');
  const focusTool = $<HTMLSelectElement>('focusTool');

  focusTool.addEventListener('change', () => {
    tool.value = focusTool.value;
    tool.dispatchEvent(new Event('change', { bubbles: true }));
  });
  tool.addEventListener('change', () => {
    focusTool.value = tool.value;
  });
  focus.addEventListener('change', () => host.selectMount(focus.value));

  let filtered = false;
  function filter() {
    let visible = 0;
    const query = search.value.trim().toLowerCase();
    if (!query && !filtered) {
      return;
    }
    filtered = !!query;
    for (const button of Array.from($('mountList').querySelectorAll<HTMLButtonElement>('button'))) {
      const matches = (button.textContent ?? '').toLowerCase().includes(query);
      setHidden(button, !matches);
      if (matches) {
        visible++;
      }
    }
    setHidden($('mountSearchEmpty'), visible > 0 || !query);
    for (const block of $('mountList').querySelectorAll<HTMLElement>('.rowBatch')) {
      setHidden(block, !block.querySelector('button:not([hidden])'));
    }
  }
  search.addEventListener('input', filter);

  const menus = ['openMenu', 'moreMenu', 'shipNav'].map((id) => $<HTMLDetailsElement>(id));
  for (const menu of menus) {
    menu.addEventListener('keydown', (e) => {
      if (!['ArrowDown', 'ArrowUp'].includes(e.key)) {
        return;
      }
      e.preventDefault();
      menu.open = true;
      const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[
        e.key === 'ArrowDown' ? (i + 1) % buttons.length : i <= 0 ? buttons.length - 1 : i - 1
      ]?.focus();
    });
    menu.addEventListener('toggle', () => {
      if (menu.open) {
        for (const other of menus) {
          if (other !== menu) {
            other.open = false;
          }
        }
      }
    });
    menu.querySelectorAll('button').forEach((button) =>
      button.addEventListener('click', () => {
        menu.open = false;
      }),
    );
  }
  document.addEventListener('pointerdown', (event) => {
    for (const menu of menus) {
      if (!menu.contains(event.target as Node)) {
        menu.open = false;
      }
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      for (const menu of menus) {
        if (menu.open) {
          menu.open = false;
          menu.querySelector('summary')?.focus();
        }
      }
    }
  });

  const review = $<HTMLDialogElement>('exportReviewDialog');
  const scope = $<HTMLSelectElement>('exportReviewScope');
  const format = $<HTMLSelectElement>('exportReviewFormat');
  const continueExport = $<HTMLButtonElement>('exportReviewContinue');
  function reviewState() {
    const state = host.exportState(scope.value);
    $('exportReviewSummary').textContent =
      state.names.join(', ') + ' · ' + state.mounts + ' weapon mounts';
    const checks = $('exportReviewChecks');
    checks.replaceChildren();
    const errors = state.issues.filter((i) => i.kind === 'error'),
      warnings = state.issues.filter((i) => i.kind === 'warning');
    const summary = document.createElement('span');
    const count = (n: number, name: string) => n + ' ' + name + (n === 1 ? '' : 's');
    summary.className = 'reviewSummary';
    summary.textContent = state.issues.length
      ? (errors.length ? '× ' + count(errors.length, 'blocking error') : '✓ No blocking errors') +
        (warnings.length ? '   ⚠ ' + count(warnings.length, 'warning') : '')
      : '✓ Layout checks passed · No errors or warnings';
    checks.append(summary);
    for (const issue of [...errors, ...warnings]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = issue.kind;
      button.textContent = (issue.kind === 'error' ? '× ' : '⚠ ') + issue.text;
      button.onclick = () => {
        review.close();
        issue.open();
      };
      checks.append(button);
    }

    continueExport.disabled = !!errors.length;
    $('exportReviewNext').textContent = errors.length
      ? 'Choose an issue above to return to the design. Correct the errors before exporting.'
      : warnings.length
        ? 'You can continue or choose a warning to inspect it.'
        : format.value === 'package'
          ? 'Next: choose the package name/version, then its destination folder.'
          : 'Next: choose the layout file destination' + (scope.value === 'all' ? ' folder.' : '.');
  }
  $('reviewExport').addEventListener('click', () => {
    reviewState();
    review.showModal();
    if (continueExport.disabled) {
      $('exportReviewChecks').querySelector('button')?.focus();
    } else {
      continueExport.focus();
    }
  });
  // A queued close may arrive after the next review has already opened.
  review.addEventListener('close', () => {
    if (!review.open) {
      $('exportReviewChecks').replaceChildren();
    }
  });
  $('exportReviewClose').addEventListener('click', () => review.close());
  scope.addEventListener('change', reviewState);
  format.addEventListener('change', reviewState);
  continueExport.addEventListener('click', () => {
    reviewState();
    if (continueExport.disabled) {
      return;
    }
    const id =
      format.value === 'package'
        ? scope.value === 'all'
          ? 'exportAll'
          : 'exportPackage'
        : scope.value === 'all'
          ? 'exportShipsAll'
          : 'export';
    review.close();
    // Delegate to the original operation so snapshot and publication rules hold.
    $<HTMLButtonElement>(id).click();
  });

  function fileState(dirty: boolean) {
    if ($('projectFileState').dataset.dirty === String(dirty)) {
      return;
    }
    $('projectFileState').textContent = dirty ? '● Unsaved changes' : 'No new edits';
    $('projectFileState').dataset.dirty = String(dirty);
  }
  return {
    fileState,
    picker,
    filter,
    refresh(project: Project, selected: string, dirty: boolean, choicesChanged: boolean) {
      picker(project, selected, choicesChanged);
      setCaption($('selectionSummary'), selected ? '· ' + selected : '');
      setHidden($('objectBrowser'), tool.value !== 'weapons');
      setHidden(focus.closest('.focus-picker') as HTMLElement, tool.value !== 'weapons');
      focusTool.value = tool.value;
      fileState(dirty);
      if (choicesChanged) {
        filter();
      }
    },
  };
}

import { setHidden, setDisabled } from './control-state';
import { setCaption } from './canvas-frame';
import { mountOptions } from './mount-options';
import type { Project } from './core';

import { installHeaderMenus } from './header-menus';
import { projectPicker, type FileChoice } from './project-picker';
interface ExportState {
  names: string[];
  mounts: number;
  issues: { kind: 'error' | 'warning'; text: string; open: () => void }[];
}
interface Host {
  runFile: (id: string, ids?: string[]) => void;
  choices: () => FileChoice[];
  selectMount: (id: string) => void;

  exportState: (scope: string[]) => ExportState;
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

  installHeaderMenus(['openMenu', 'moreMenu', 'shipNav'].map((id) => $<HTMLDetailsElement>(id)));
  const review = $<HTMLDialogElement>('exportReviewDialog');
  const projectSelection = projectPicker($('fileRows'), reviewState);
  let scope = 'current',
    format = 'package',
    saving = false;
  const confirm = $<HTMLButtonElement>('exportReviewContinue');
  const docs = () =>
    host
      .choices()
      .filter((d) => (scope === 'current' ? d.current : scope === 'all' || projectSelection.has(d.id)));
  function reviewState() {
    const selected = docs(),
      total = host.choices().length;
    const state = host.exportState(selected.map((d) => d.id));
    $('projectPicker').hidden = scope !== 'selected';
    for (const group of ['exportReviewScope', 'exportReviewFormat']) {
      for (const button of $(group).querySelectorAll('button')) {
        button.setAttribute(
          'aria-pressed',
          String(button.value === (group === 'exportReviewScope' ? scope : format)),
        );
        if (button.value === 'all') {
          button.textContent = 'All designs (' + total + ')';
        }
      }
    }
    $('exportReviewSummary').textContent = !selected.length
      ? 'No designs selected'
      : (selected.length === 1 ? state.names[0] : selected.length + ' of ' + total + ' designs') +
        ' · ' +
        state.mounts +
        ' weapon mounts';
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

    if (!selected.length) {
      checks.replaceChildren();
    }
    const countText = selected.length === 1 ? '1 design' : selected.length + ' designs';
    confirm.disabled = !selected.length;
    confirm.textContent = !selected.length
      ? saving
        ? 'Save projects'
        : 'Export designs'
      : errors.length
        ? 'Resolve errors →'
        : saving
          ? 'Save ' + countText
          : 'Export ' + countText + ' ↗';
    $('exportReviewNext').textContent = !selected.length
      ? 'Choose a design above or use Select all.'
      : errors.length
        ? 'Select a problem to inspect it. Resolve errors opens the first one.'
        : saving
          ? 'Choose a folder for ' + countText + '. Only successful saves update recovery.'
          : (format === 'package' ? 'One design package' : 'Layout output') +
            ' · ' +
            countText +
            '. Export leaves unsaved edits unchanged.';
    return errors;
  }
  function openReview(id: string) {
    saving = id === 'saveSelected';
    scope =
      saving || id === 'exportSelected'
        ? 'selected'
        : id === 'exportAll' || id === 'exportShipsAll'
          ? 'all'
          : 'current';
    format = id === 'exportShipsAll' ? 'ship' : 'package';
    $('fileKicker').textContent = saving ? 'SHIPWRIGHT　/　SAVE' : 'SHIPWRIGHT　/　EXPORT';
    $('exportReviewTitle').textContent = saving ? 'Save selected projects' : 'Export designs';
    $('checksTitle').textContent = saving ? 'PROJECT CHECKS' : 'EXPORT CHECKS';
    $('exportReviewScope').hidden = $('exportReviewFormat').hidden = saving;
    projectSelection.reset(host.choices());
    reviewState();
    review.showModal();
    review.querySelector('.fileBody')!.scrollTop = 0;
    (scope === 'selected' ? $('pickAll') : confirm).focus();
  }
  for (const group of ['exportReviewScope', 'exportReviewFormat']) {
    for (const button of $(group).querySelectorAll('button')) {
      button.onclick = () => {
        if (group === 'exportReviewScope') {
          scope = button.value;
        } else {
          format = button.value;
        }
        reviewState();
      };
    }
  }
  $('pickAll').onclick = () => projectSelection.all(true);
  $('pickNone').onclick = () => projectSelection.all(false);
  for (const id of ['fileCancel', 'exportReviewClose']) {
    $(id).onclick = () => review.close();
  }
  review.onclose = () => {
    if (!review.open) {
      projectSelection.reset([]);
      $('exportReviewChecks').replaceChildren();
    }
  };
  confirm.onclick = () => {
    const errors = reviewState();
    if (confirm.disabled) {
      return;
    }
    const ids = docs().map((d) => d.id);
    review.close();
    if (errors.length) {
      errors[0].open();
      return;
    }
    host.runFile(
      saving ? 'saveSelected' : format === 'package' ? 'exportPackage' : 'export',
      scope === 'current' ? undefined : ids,
    );
  };
  function fileState(dirty: boolean) {
    if ($('projectFileState').dataset.dirty === String(dirty)) {
      return;
    }
    $('projectFileState').textContent = dirty ? '● Unsaved changes' : 'No new edits';
    $('projectFileState').dataset.dirty = String(dirty);
  }
  return {
    openReview,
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

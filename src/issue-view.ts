import type { Action } from './action-map';
import { replaceList } from './row-batch';
type Line = { kind: string; text: string; action?: Action };

// Own only the current projection. Read the current action at click time,
// including when two warnings look identical but have different targets.
export function issueView(root: HTMLElement, go: (action: Action) => void) {
  let rows: HTMLElement[] = [];
  let lines: readonly Line[] = [];
  root.addEventListener('click', (e) => {
    const button = e.target instanceof Element ? e.target.closest('button') : null;
    if (!button || !root.contains(button)) {
      return;
    }
    const i = Number(button.dataset.issue);
    if (rows[i] !== button) {
      return;
    }
    const target = lines[i]?.action;
    if (target) {
      go(target);
    }
  });
  return (current: readonly Line[] | undefined) => {
    if (!current) {
      if (root.firstChild) {
        root.replaceChildren();
        lines = [];
        rows = [];
      }
      return;
    }
    lines = current;
    if (!current.length) {
      rows = [];
      if (root.textContent !== '✓ Layout checks passed') {
        root.textContent = '✓ Layout checks passed';
      }
      return;
    }
    let attachedPrefix = Math.min(rows.length, current.length);
    let changed = rows.length !== current.length;
    rows.length = current.length;
    for (let i = 0; i < current.length; i++) {
      const { kind, text, action } = current[i];
      const tag = action ? 'button' : 'div';
      let row = rows[i];
      if (!row || row.localName !== tag) {
        attachedPrefix = Math.min(attachedPrefix, i);
        row = rows[i] = document.createElement(tag);
        if (action) {
          row.dataset.issue = String(i);
        }
        changed = true;
      }
      if (row.className !== kind) {
        row.className = kind;
      }
      if (row.textContent !== text) {
        row.textContent = text;
      }
      if (action && row.title !== 'Go to ' + action.name) {
        row.title = 'Go to ' + action.name;
      }
    }
    if (changed) {
      replaceList(root, rows, attachedPrefix);
    }
  };
}

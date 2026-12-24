import { loadPanels, savePanels } from './panel-state.ts';
import type { validate } from './core';

// Expand the visible world on either side while keeping the previous pixel scale.
// The same SVG transform drives drawing and inverse pointer hit testing.
export function anchoredBox(
  width: number,
  height: number,
  w: number,
  h: number,
  right: number,
  left = 0,
) {
  if ((!right && !left) || width <= right + left || !height) {
    return { w, h, shift: 0 };
  }
  const scale = Math.min((width - right - left) / w, height / h);
  return { w: width / scale, h: height / scale, shift: (right - left) / (2 * scale) };
}

export function installInspector(finish: () => void, redraw: () => void) {
  const panel = document.getElementById('inspector')!;
  const toggle = document.getElementById('inspectorToggle') as HTMLButtonElement;
  const summary = document.getElementById('issueSummary')!;
  const state = loadPanels();
  const tools = document.getElementById('toolsPanel')!;
  const edge = document.getElementById('toolsToggle') as HTMLButtonElement;
  let right = 0,
    left = 0,
    counts = '';

  function describe(button: HTMLButtonElement, open: boolean, name: string) {
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', (open ? 'Hide ' : 'Show ') + name);
  }
  function apply() {
    document.body.dataset.layout = state.tools ? 'studio' : 'focus';
    panel.hidden = !state.inspector;
    describe(edge, state.tools, 'editing tools');
    describe(toggle, state.inspector, 'inspector');
  }
  function set(side: 'tools' | 'inspector', open: boolean) {
    if (state[side] === open) {
      return;
    }
    finish();
    if (side === 'tools') {
      left = open ? 0 : tools.offsetWidth;
    } else {
      right = open ? 0 : panel.offsetWidth;
    }
    state[side] = open;
    apply();
    savePanels(state);
    redraw();
  }
  apply();
  edge.onclick = () => set('tools', !state.tools);
  toggle.onclick = () => set('inspector', !state.inspector);

  function update({ errors, warnings }: ReturnType<typeof validate>) {
    const next = [errors.length, warnings.length].join('/');
    if (next === counts) {
      return;
    }
    counts = next;
    const descriptions: string[] = [];
    function badge(id: string, count: number, noun: string) {
      const node = document.getElementById(id)!;
      node.hidden = !count;
      node.textContent = String(count);
      if (count) {
        descriptions.push(count + ' ' + noun + (count === 1 ? '' : 's'));
      }
    }
    badge('errorCount', errors.length, 'error');
    badge('warningCount', warnings.length, 'warning');
    summary.textContent = descriptions.join(', ') || 'Layout checks passed';
  }

  return {
    update,
    get left() {
      return left;
    },
    get right() {
      return right;
    },
    center() {
      right = left = 0;
    },
    reset() {
      left = right = 0;
      state.tools = state.inspector = true;
      apply();
      return savePanels(state);
    },
    revealTools() {
      set('tools', true);
    },
    reveal() {
      set('inspector', true);
      panel.focus();
    },
  };
}

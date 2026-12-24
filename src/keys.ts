import { lookup } from './action-map';
import type { Navigation } from './navigation';
export function installKeys(nav: Navigation) {
  const list = document.createElement('div'),
    trigger = document.getElementById('keys')!;
  list.id = 'keyList';
  list.popover = 'auto';
  list.setAttribute('aria-label', 'Canvas shortcuts');
  list.innerHTML =
    '<h2>Canvas shortcuts</h2><p>Pan <kbd>Middle mouse + drag</kbd></p><p>Zoom at pointer <kbd>Wheel</kbd></p><p>Find <kbd>Ctrl + F</kbd></p><p>Undo / redo <kbd>Ctrl + Z / Y</kbd></p><p>Select multiple <kbd>Ctrl + Click</kbd></p><p>Select an area <kbd>Shift + drag</kbd></p><p>Toggle marker <kbd>Shift + Space</kbd></p><p>Move on canvas <kbd>Arrows</kbd></p><p>Ten steps <kbd>Shift + Arrows</kbd></p><hr><section></section><p role="status"></p><button>Restore defaults</button>';
  document.body.append(list);
  const choices = ['', 'F2', 'F3', 'F4', 'F6', 'F7', 'F8', 'F9'],
    defaults = ['F2', 'F3', 'F4', 'F6'];
  const actions = ['origin', 'layerControls', 'inspector', 'compareScale'].map(lookup);
  const notice = list.querySelector<HTMLElement>('[role=status]')!,
    store = 'canvas.keys.1';
  let keys = defaults;
  try {
    const a = JSON.parse(localStorage.getItem(store) || 'null');
    if (
      Array.isArray(a) &&
      a.length === actions.length &&
      a.every((k) => choices.includes(k)) &&
      new Set(a.filter(Boolean)).size === a.filter(Boolean).length
    ) {
      keys = a;
    }
  } catch {
    // Keep the default bindings if the stored map cannot be read.
  }
  function run(i: number) {
    if (list.matches(':popover-open')) {
      list.hidePopover();
    }
    nav.go(actions[i]);
  }
  function save(a: string[]) {
    keys = a;
    notice.textContent = 'Saved locally';
    try {
      localStorage.setItem(store, JSON.stringify(keys));
    } catch {
      notice.textContent = 'Session only. Preferences unavailable.';
    }
    sync();
  }
  const inputs = actions.map((act, i) => {
    const row = document.createElement('div'),
      button = document.createElement('button'),
      select = document.createElement('select');
    button.textContent = act.name;
    button.onclick = () => run(i);
    select.setAttribute('aria-label', act.name + ' shortcut');
    for (const key of choices) {
      select.add(new Option(key || 'Off', key));
    }
    select.onchange = () => {
      const other = keys.indexOf(select.value);
      if (select.value && other !== -1 && other !== i) {
        select.value = keys[i];
        notice.textContent = 'Already used by ' + actions[other].name;
        return;
      }
      save(keys.map((k, j) => (i === j ? select.value : k)));
    };
    row.append(button, select);
    list.querySelector('section')!.append(row);
    return select;
  });
  function sync() {
    inputs.forEach((s, i) => (s.value = keys[i]));
  }
  sync();
  list.querySelector<HTMLButtonElement>(':scope > button')!.onclick = () => save(defaults);
  function position() {
    if (!list.matches(':popover-open')) {
      return;
    }
    const r = trigger.getBoundingClientRect();
    list.style.bottom = innerHeight - r.top + 6 + 'px';
    list.style.left =
      Math.max(8, Math.min(innerWidth - list.offsetWidth - 8, r.right - list.offsetWidth)) + 'px';
  }
  window.addEventListener('resize', position);
  list.ontoggle = () => {
    if (!list.matches(':popover-open')) {
      return;
    }
    position();
    notice.textContent = 'Select a key to customize.';
    list.querySelector('button')!.focus();
  };
  document.addEventListener('keydown', (e) => {
    if (
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.shiftKey ||
      e.repeat ||
      document.querySelector('dialog[open]') ||
      (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')
    ) {
      return;
    }
    const i = keys.indexOf(e.key);
    if (i < 0 || !e.key) {
      return;
    }
    e.preventDefault();
    run(i);
  });
}

import type { Navigation } from './navigation';

export function installFind(nav: Navigation) {
  const get = (id: string) => document.getElementById(id)!;

  const dialog = document.createElement('dialog');
  dialog.id = 'actionDialog';
  dialog.setAttribute('aria-labelledby', 'actionTitle');
  dialog.innerHTML =
    '<div class="comparisonHeader"><h2 id="actionTitle">Find an action</h2><button id="actionClose">Close</button></div><label>Search tools and settings<input type="search" autocomplete="off" id="actionQuery" placeholder="Try hull ID, layers or LE01"></label><p role="status" id="actionCount"></p><div id="actions"></div>';
  document.body.append(dialog);
  const input = get('actionQuery') as HTMLInputElement;
  const list = get('actions');
  let matches: ReturnType<Navigation['search']> = [];
  list.onclick = (event) => {
    const button = (event.target as Element).closest('button');
    if (!button || !list.contains(button)) {
      return;
    }
    const match = matches[Number(button.dataset.match)];
    if (match) {
      dialog.close();
      nav.go(match);
    }
  };
  function populate() {
    const items = nav.search(input.value);
    get('actionCount').textContent = items.length
      ? items.length + (items.length === 1 ? ' result' : ' results') + ' · Enter opens the first match'
      : 'No matching action. Try a shorter word.';
    matches = items;
    const browsing = !input.value.trim();
    const groups = new Map<string, HTMLElement>();
    const content = document.createDocumentFragment();
    for (const [index, item] of items.entries()) {
      const b = document.createElement('button');
      b.textContent = item.name;
      if (browsing) {
        let group = groups.get(item.area);
        if (!group) {
          group = document.createElement('div');
          group.setAttribute('role', 'group');
          group.setAttribute('aria-label', item.area);
          const title = document.createElement('h3');
          title.textContent = item.area;
          group.append(title);
          groups.set(item.area, group);
          content.append(group);
        }
        group.append(b);
      } else {
        const area = document.createElement('small');
        area.textContent = item.area;
        b.append(area);
        content.append(b);
      }
      b.dataset.match = String(index);
    }
    list.replaceChildren(content);
    list.scrollTop = 0;
  }
  function open() {
    if (document.querySelector('dialog[open]')) {
      return;
    }
    const opener = document.activeElement;
    const menu = opener?.closest('.file-menu');
    if (menu) {
      menu.querySelector('summary')?.focus();
    }
    if (!get('geometryMenu').hidden) {
      get('geometryMenu').hidden = true;
      get(document.body.dataset.layout === 'focus' ? 'focusTool' : 'editTool').focus();
    }
    document.querySelectorAll<HTMLDetailsElement>('.file-menu').forEach((m) => (m.open = false));
    input.value = '';
    populate();
    dialog.showModal();
    input.focus();
  }
  get('findAction').onclick = open;
  get('actionClose').onclick = () => dialog.close();
  dialog.onclose = () => {
    // A queued close event can run after a rapid reopen.
    if (!dialog.open) {
      matches = [];
      list.replaceChildren();
      input.value = '';
      get('actionCount').textContent = '';
    }
  };
  input.oninput = populate;
  dialog.onkeydown = (e) => {
    if (e.isComposing) {
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      dialog.close();
      return;
    }
    const buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>('#actions button'));
    if (e.key === 'Enter' && e.target === input) {
      e.preventDefault();
      buttons[0]?.click();
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && buttons.length) {
      e.preventDefault();
      const i = buttons.indexOf(e.target as HTMLButtonElement) + (e.key === 'ArrowDown' ? 1 : -1);
      if (e.target === input && e.key === 'ArrowUp') {
        buttons[buttons.length - 1].focus();
      } else {
        (buttons[i] ?? input).focus();
      }
    }
  };
  document.addEventListener('keydown', (e) => {
    if (
      e.defaultPrevented ||
      e.isComposing ||
      !e.ctrlKey ||
      e.altKey ||
      e.shiftKey ||
      e.metaKey ||
      e.key.toLowerCase() !== 'f'
    ) {
      return;
    }
    if (dialog.open) {
      e.preventDefault();
      if (!e.repeat) {
        input.select();
      }
    } else if (!document.querySelector('dialog[open]')) {
      e.preventDefault();
      if (!e.repeat) {
        open();
      }
    }
  });
  const search = get('mountSearch') as HTMLInputElement;
  search.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      const first = document.querySelector<HTMLButtonElement>('#mountList button:not([hidden])');
      first?.focus();
      if (e.key === 'Enter') {
        first?.click();
      }
    }
  });
}

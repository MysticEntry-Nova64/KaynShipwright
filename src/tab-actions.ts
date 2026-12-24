type Tab = {
  id: string;
  project: { hull: { hullName: string; hullId: string } };
  session: { dirty: boolean };
};
type Host<T extends Tab> = {
  tabs: T[];
  busy: () => boolean;
  save: (d: T) => Promise<boolean>;
  close: (d: T) => void;
  combine: (a: T, b: T) => void;
  prepare: () => void;
};
export function installTabActions<T extends Tab>(host: Host<T>) {
  const menu = document.createElement('div');
  menu.id = 'shipMenu';
  menu.popover = 'auto';
  menu.setAttribute('role', 'menu');
  document.body.append(menu);
  let anchor: HTMLButtonElement | undefined;
  const dismiss = () => {
    menu.hidePopover();
    if (anchor?.isConnected) {
      anchor.focus({ preventScroll: true });
    }
    anchor = undefined;
    menu.replaceChildren();
  };
  menu.addEventListener('toggle', () => {
    if (!menu.matches(':popover-open')) {
      menu.replaceChildren();
      anchor = undefined;
    }
  });
  menu.onkeydown = (e) => {
    e.stopPropagation();
    const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:enabled'));
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      dismiss();
      return;
    }
    const next = (
      { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 } as Record<string, number>
    )[e.key];
    if (next !== undefined) {
      e.preventDefault();
      items.at(next % items.length)?.focus();
    }
  };
  // Share the exit artwork and layout without sharing exit commands or IDs.
  const dialog = document
    .querySelector<HTMLDialogElement>('#closeDialog')!
    .cloneNode(true) as HTMLDialogElement;
  for (const n of dialog.querySelectorAll('[id]')) {
    n.id = 'tab' + n.id;
  }
  dialog.id = 'tabCloseDialog';
  dialog.setAttribute('aria-labelledby', 'tabcloseTitle');
  dialog.setAttribute('aria-describedby', 'tabcloseDescription');
  dialog
    .querySelector('[data-dialog-artwork]')
    ?.setAttribute('data-dialog-artwork', 'tabcloseAssistantFallback');
  const get = (id: string) => dialog.querySelector<HTMLElement>('#tabclose' + id)!;
  const [keep, save, discard] = dialog.querySelectorAll('button');
  save.innerHTML =
    '<strong>Save and close</strong><small>Save a project file before closing this tab.</small>';
  discard.innerHTML =
    '<strong>Close without saving</strong><small>Discard this tab’s unsaved changes. Saved files stay on disk.</small>';
  keep.querySelector('small')!.textContent = 'Leave this ship open.';
  dialog.querySelector('.eyebrow')!.textContent = 'UNSAVED CHANGES';
  for (const action of [keep, save, discard]) {
    const hint = action.querySelector('small')!;
    action.title = hint.textContent!;
    action.setAttribute('aria-description', action.title);
    hint.remove();
  }
  document.body.append(dialog);
  keep.onclick = () => dialog.close();
  dialog.oncancel = (e) => {
    if (save.disabled) {
      e.preventDefault();
    }
  };
  dialog.onclose = () => {
    if (!dialog.open) {
      save.onclick = discard.onclick = null;
    }
  };
  function requestClose(d: T) {
    if (!d.session.dirty) {
      host.close(d);
      return;
    }
    get('Title').textContent = 'Close ' + d.project.hull.hullName + '?';
    get('Description').textContent = 'Save your changes before closing?';
    const error = get('Error');
    error.hidden = true;
    discard.onclick = () => {
      dialog.close();
      host.close(d);
    };
    save.onclick = async () => {
      keep.disabled = discard.disabled = save.disabled = true;
      let ok = false;
      try {
        ok = await host.save(d);
      } finally {
        keep.disabled = discard.disabled = save.disabled = false;
      }
      if (ok && !d.session.dirty) {
        dialog.close();
        host.close(d);
      } else {
        error.hidden = false;
        error.textContent = 'Save incomplete. This ship is still open.';
        keep.focus();
      }
    };
    dialog.showModal();
    keep.focus();
  }
  function open(event: MouseEvent, d: T) {
    event.preventDefault();
    host.prepare();
    anchor = event.target instanceof Element ? (event.target.closest('button') ?? undefined) : undefined;
    menu.replaceChildren();
    if (!anchor) {
      return;
    }
    const rect = anchor.getBoundingClientRect();
    const label = (title: string) => {
      const h = document.createElement('div');
      h.textContent = title;
      menu.append(h);
      menu.setAttribute('aria-label', title);
    };
    const item = (text: string, action: () => void, disabled = false, stay = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.disabled = disabled;
      b.setAttribute('role', 'menuitem');
      b.onpointermove = () => {
        if (document.activeElement !== b) {
          b.focus({ preventScroll: true });
        }
      };
      b.onclick = () => {
        if (!stay) {
          dismiss();
        }
        if (host.tabs.includes(d) && !host.busy()) {
          action();
        }
      };
      menu.append(b);
      return b;
    };
    const position = () => {
      menu.style.left = Math.max(4, Math.min(rect.left, innerWidth - menu.offsetWidth - 6)) + 'px';
      menu.style.top =
        Math.max(4, Math.min(rect.bottom + 5, innerHeight - menu.offsetHeight - 6)) + 'px';
      menu.querySelector<HTMLButtonElement>('button:enabled')?.focus();
    };
    function main() {
      menu.replaceChildren();
      label(d.project.hull.hullName);
      const single = host.tabs.length < 2;
      item('Close', () => requestClose(d), single);
      item('Save', () => void host.save(d));
      item(
        'Combine',
        () => {
          menu.replaceChildren();
          label('Attach to ' + d.project.hull.hullName);
          host.tabs.forEach((other, i) => {
            if (other !== d) {
              item(i + 1 + ' · ' + other.project.hull.hullName, () => {
                if (host.tabs.includes(other)) {
                  host.combine(d, other);
                }
              }).title = other.project.hull.hullId;
            }
          });
          item('‹ Back', main, false, true);
          position();
        },
        single,
        true,
      ).className = 'more';
      if (single) {
        label('Keep one ship open');
      }
      if (!menu.matches(':popover-open')) {
        menu.showPopover();
      }
      position();
    }
    if (!host.busy()) {
      main();
    }
  }
  return { open };
}

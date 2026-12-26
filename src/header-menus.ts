export function installHeaderMenus(menus: HTMLDetailsElement[]) {
  for (const menu of menus) {
    menu.addEventListener('keydown', (e) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)
      ) {
        return;
      }
      e.preventDefault();
      menu.open = true;
      const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'Home' || e.key === 'End') {
        buttons[e.key === 'Home' ? 0 : buttons.length - 1]?.focus();
        return;
      }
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
    // The trigger must own focus before a command opens a modal.
    // Find can invoke these buttons while the menu is closed.
    menu.addEventListener(
      'click',
      (event) => {
        if (!menu.open || !(event.target instanceof Element) || !event.target.closest('button')) {
          return;
        }
        menu.querySelector('summary')?.focus({ preventScroll: true });
        menu.open = false;
      },
      true,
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
}

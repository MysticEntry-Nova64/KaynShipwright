import type { Project } from './core';
type Tab = { project: Project; example?: boolean; session: { dirty: boolean } };
// Weak identity keeps a tab paired with its document through index changes.
// Handlers belong to the strip and never capture a document or its history.
export function tabStrip<T extends Tab>(
  root: HTMLElement,
  docs: T[],
  open: (i: number) => void,
  menu: (e: MouseEvent, d: T) => void,
) {
  const nodes = new WeakMap<T, HTMLButtonElement>();
  // The strip lives for the editor lifetime. Never keep a closed document in the reveal queue.
  let current: HTMLButtonElement | undefined;
  let queued = false;
  function reveal() {
    if (queued) {
      return;
    }
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    });
  }
  // Dirty and recovery captions resize the strip even during a normal edit.
  let previousWidth = 0;
  new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width;
    if (width < previousWidth) {
      reveal();
    }
    previousWidth = width;
  }).observe(root.parentElement ?? root);

  function index(e: Event) {
    const button = e.target instanceof Element ? e.target.closest('button') : null;
    const i = Number(button?.dataset.dropIndex);
    return button && docs[i] && nodes.get(docs[i]) === button ? i : -1;
  }
  root.addEventListener('click', (e) => {
    const i = index(e);
    if (i >= 0) {
      open(i);
    }
  });
  root.addEventListener('contextmenu', (e) => {
    const i = index(e);
    if (i >= 0) {
      menu(e, docs[i]);
    }
  });
  return (active: number) => {
    docs.forEach((d, i) => {
      let button = nodes.get(d);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-haspopup', 'menu');
        button.title = 'Switch ship. Right-click for Close, Save or Combine.';
        const image = document.createElement('img');
        image.alt = '';
        button.append(image, document.createElement('span'));
        nodes.set(d, button);
      }
      if (button.dataset.dropIndex !== String(i)) {
        button.dataset.dropIndex = String(i);
      }
      button.classList.toggle('active', i === active);
      if (i === active) {
        if (!button.hasAttribute('aria-current')) {
          button.setAttribute('aria-current', 'true');
        }
      } else {
        button.removeAttribute('aria-current');
      }
      const image = button.firstElementChild as HTMLImageElement;
      if (image.getAttribute('src') !== d.project.image) {
        image.src = d.project.image;
      }
      const label = button.lastElementChild!;
      const text =
        d.project.hull.hullName +
        ' · ' +
        d.project.hull.hullSize +
        (d.example ? ' · Example' : '') +
        (d.session.dirty ? ' *' : '');
      if (label.textContent !== text) {
        label.textContent = text;
        button.title = text + '\nSwitch ship. Right-click for Close, Save or Combine.';
      }
      if (root.children[i] !== button) {
        root.insertBefore(button, root.children[i] ?? null);
      }
    });
    while (root.children.length > docs.length) {
      root.lastElementChild!.remove();
    }
    const next = docs[active] && nodes.get(docs[active]);
    if (current !== next) {
      current = next;
      if (next) {
        reveal();
      }
    }
  };
}

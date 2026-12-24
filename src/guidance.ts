import { setHidden } from './control-state';
const explanations: Record<string, string> = {
  findAction: 'Find tools and actions · Ctrl + F',
  helpAction: 'Tool help and color guide',
  fit: 'Center and fit the ship. Hold the middle mouse button and drag to pan. Scroll to zoom at the pointer.',
  resetWorkspace: 'Restore the default workspace. You can cancel before anything changes.',
  compareScale: 'Compare your ship with existing hulls.',
  workspaceState: 'Recovery restores open drafts here. Save project writes a separate editable file.',
  name: 'The name shown on the design tab. Changing it leaves the Hull ID alone.',
  hullId: 'The unique identifier Starsector uses for this ship. Other game files may refer to this ID.',
  class: 'Layout class. Open Ship statistics to set the standalone export class and values.',
  spritePath:
    'The path to the ship image relative to the game or mod folder. Editing the path does not replace the artwork.',
  scale:
    '100% keeps the current size. 150% makes it half again as large. Resize changes the ship and its layout together.',
  raw: 'Inspect and copy the active ship’s hull data as read-only JSON.',
  mass: 'Show or hide the hull center on the canvas. This is the game’s rotation point, not calculated physical mass.',
  origin: 'Move the point the ship rotates around. Use Mass to see it on the canvas.',
  slotId: 'A unique label for this marker in the ship file. Other files may refer to this label.',
  forward: 'Distance from the hull center along the ship’s length. Positive values are toward the bow.',
  port: 'Distance from the hull center across the ship. Port is the left side when facing the bow.',
  slotCategory: 'The kind of equipment accepted by this marker.',
  slotSize: 'The equipment size assigned to this marker in the layout.',
  slotMount:
    'The display style used in the layout. A hardpoint is fixed, a turret can rotate, and hidden omits the visible mount.',
  'layer-showGrid': 'Show or hide the canvas grid.',
  'layer-showBounds': 'Show the hull outline and engines. Active editing guides stay visible.',
  'layer-showShield': 'Show the shield radius. It stays visible during shield editing.',
  'layer-showLabels': 'Show all mount labels. The selected label stays visible.',
  'layer-overlayVisible': 'Show or hide all references. Adjust each in Reference layers.',
  showGrid: 'Show or hide the background grid. This affects the canvas only.',
};
export function installGuidance() {
  const el = (id: string) => document.getElementById(id)!;
  const help = el('helpDialog') as HTMLDialogElement;
  el('helpAction').onclick = () => {
    if (!document.querySelector('dialog[open]')) {
      help.showModal();
    }
  };
  const bubble = document.createElement('div');
  bubble.id = 'guidance';
  bubble.setAttribute('role', 'tooltip');
  bubble.hidden = true;
  document.body.append(bubble);
  let current: HTMLElement | undefined, timer: number | undefined, grace: number | undefined;
  const hide = () => {
    clearTimeout(timer);
    clearTimeout(grace);
    setHidden(bubble, true);
    current = undefined;
  };
  function show(node: HTMLElement, delay: number) {
    clearTimeout(grace);
    if (node === current) {
      return;
    }
    hide();
    const timing = document.documentElement.dataset.tips;
    if (timing === 'off') {
      return;
    }
    current = node;
    timer = window.setTimeout(
      () => {
        if (!node.getClientRects().length || document.querySelector('dialog[open]')) {
          return hide();
        }
        bubble.textContent = explanations[node.id] ?? node.getAttribute('aria-label');
        // A keyboard hint must not intercept the next pointer action on another control.
        bubble.style.pointerEvents = delay === 850 ? 'none' : 'auto';
        bubble.hidden = false;
        const r = node.getBoundingClientRect(),
          w = bubble.offsetWidth,
          h = bubble.offsetHeight;
        let x = Math.min(innerWidth - w - 10, Math.max(10, r.left + (r.width - w) / 2));
        let y = r.bottom + h + 16 <= innerHeight ? r.bottom + 6 : r.top - h - 6;
        // Keep neighboring inputs available while people read a field description.
        if (node.id === 'findAction' || node.id === 'helpAction') {
          const tabs = document.getElementById('droppedDesigns')?.getBoundingClientRect();
          if (tabs && y < tabs.bottom && y + h > tabs.top) {
            y = tabs.bottom + 5;
          }
        }
        const rail = node.closest('aside')?.getBoundingClientRect();
        if (rail) {
          x = rail.left > w + 16 ? rail.left - w - 6 : rail.right + 6;
          y = Math.min(innerHeight - h - 8, r.top + (r.height - h) / 2);
          // Keep the edge controls clickable even while a field has keyboard focus.
          const tab = el(rail.left > w + 16 ? 'inspectorToggle' : 'toolsToggle').getBoundingClientRect();
          if (y < tab.bottom + 6 && y + h > tab.top - 6) {
            y = tab.bottom + 6;
          }
        }
        bubble.style.left = x + 'px';
        bubble.style.top = Math.max(8, y) + 'px';
      },
      timing === 'slow' ? 1200 : timing === 'quick' ? 300 : delay,
    );
  }
  function leave() {
    clearTimeout(grace);
    if (bubble.hidden) {
      return hide();
    }
    grace = window.setTimeout(hide, 180);
  }
  bubble.onpointerenter = () => clearTimeout(grace);
  bubble.onpointerleave = leave;
  for (const id of [...Object.keys(explanations), 'toolsToggle', 'inspectorToggle']) {
    const node = el(id),
      area = node.closest('label') ?? node;
    node.removeAttribute('title');
    if (explanations[id]) {
      node.setAttribute('aria-description', explanations[id]);
    }
    area.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') {
        show(node, 650);
      }
    });
    area.addEventListener('pointerleave', () => {
      if (current === node) {
        leave();
      }
    });
    node.addEventListener('focus', () => {
      if (node.matches(':focus-visible')) {
        show(node, 850);
      }
    });
    node.addEventListener('blur', () => {
      if (current === node) {
        hide();
      }
    });
  }
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && !bubble.hidden) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      hide();
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target !== bubble) {
        hide();
      }
    },
    true,
  );
  document.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
  window.addEventListener('blur', hide);
}

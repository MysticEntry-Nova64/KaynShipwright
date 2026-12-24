import { Parts } from './svg-patch';
import { setCaption } from './canvas-frame';

// Overlays keys each badge by its ordered picks. The title and line are the
// existing display state. Avoid another lifetime for the group or its targets.
export function paintBadge(badge: SVGElement, dx: number, dy: number, count: number, title: string) {
  const line = badge.firstElementChild;
  if (
    line?.getAttribute('x2') === String(dx) &&
    line.getAttribute('y2') === String(dy) &&
    badge.lastElementChild?.textContent === title &&
    badge.children[2]?.textContent === String(count)
  ) {
    return;
  }
  const parts = new Parts(badge);
  parts.draw('line', { x1: 0, y1: 0, x2: dx, y2: dy, 'pointer-events': 'none' });
  parts.draw('circle', { cx: dx, cy: dy, r: 12 });
  setCaption(parts.draw('text', { x: dx, y: dy + 4, 'text-anchor': 'middle' }), String(count));
  setCaption(parts.draw('title', {}), title);
  parts.finish();
}

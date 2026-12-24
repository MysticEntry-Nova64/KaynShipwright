// Short-lived prototypes for repeated ordinary weapons. The first
// instance comes from the regular renderer. Nothing survives the draw pass.
import { mountGeometry, write } from './svg-patch';
import type { CanvasFrame } from './canvas-frame';
export class MarkerBuild {
  private shapes = new Map<string, SVGElement>();
  constructor(privateFrame: CanvasFrame) {
    this.frame = privateFrame;
  }
  private frame: CanvasFrame;
  copy(
    shape: string,
    key: string,
    stamp: string,
    id: string,
    index: number,
    x: number,
    y: number,
    r: number,
    tip: readonly number[],
  ) {
    const prototype = this.shapes.get(shape);
    if (!prototype || !this.frame.available(key)) {
      return false;
    }
    const g = prototype.cloneNode(true) as SVGElement;
    g.setAttribute('data-slot', id);
    g.setAttribute('aria-label', 'Select mount ' + id);
    write(g, 'data-position', index);
    const first = g.firstElementChild!,
      line = first.nextElementSibling!,
      caption = line.nextElementSibling;
    // Only new markers from this draw qualify, before layout or suppression.
    // Replace the cloned glyph data in place, including missing/blank IDs.
    if (caption) {
      write(caption, 'x', x + r + 2);
      write(caption, 'y', y + 1.5);
      if (caption.firstChild && id) {
        caption.firstChild.nodeValue = id;
      } else {
        caption.textContent = id;
      }
    }
    const rect = first.localName === 'rect';
    // Shape includes radius, angle and mount kind. Equal origins on one axis
    // therefore also have equal tips on that axis, in the same image space.
    const origin = mountGeometry.get(prototype);
    if (origin?.x !== x) {
      first.setAttribute(rect ? 'x' : 'cx', String(rect ? x - r : x));
      line.setAttribute('x1', String(x));
      line.setAttribute('x2', String(tip[0]));
    }
    if (origin?.y !== y) {
      first.setAttribute(rect ? 'y' : 'cy', String(rect ? y - r : y));
      line.setAttribute('y1', String(y));
      line.setAttribute('y2', String(tip[1]));
    }
    // Adjacent mounts often share a row or column. Keep only the latest exemplar.
    this.shapes.set(shape, g);
    mountGeometry.set(g, { x, y, r, id });
    this.frame.adopt(key, stamp, g);
    return true;
  }
  remember(shape: string, node: SVGElement) {
    if (this.shapes.size < 32 && !this.shapes.has(shape)) {
      this.shapes.set(shape, node);
    }
  }
}

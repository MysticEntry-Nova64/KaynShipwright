// Cache canvas-relative geometry only. Screen offsets for pointer input must stay live.
export type Metrics = { scale: number; view: { x: number; y: number; w: number; h: number } };
export class Viewport {
  private svg: SVGSVGElement;
  // The two most recent view boxes share one layout epoch. No document references.
  private readonly recent = new Map<string, Metrics>();
  private dimensions?: { width: number; height: number; left: number; right: number };
  constructor(svg: SVGSVGElement) {
    this.svg = svg;
  }
  invalidate() {
    this.recent.clear();
    this.dimensions = undefined;
  }
  size(left: number, right: number) {
    const dimensions = this.dimensions;
    if (dimensions && dimensions.left === left && dimensions.right === right) {
      return dimensions;
    }
    this.recent.clear();
    return (this.dimensions = {
      width: this.svg.clientWidth,
      height: this.svg.clientHeight,
      left,
      right,
    });
  }
  read(): Metrics | undefined {
    const svg = this.svg;
    const key = svg.getAttribute('viewBox') ?? '';
    const hit = this.recent.get(key);
    if (hit) {
      if (this.recent.size === 2 && this.recent.keys().next().value === key) {
        this.recent.delete(key);
        this.recent.set(key, hit);
      }
      return hit;
    }
    const screenMatrix = svg.getScreenCTM();
    if (!screenMatrix || screenMatrix.a <= 0) {
      return;
    }
    const clientRect = svg.getBoundingClientRect();
    if (!clientRect.width || !clientRect.height) {
      return;
    }
    const value = {
      scale: screenMatrix.a,
      view: {
        x: clientRect.left - screenMatrix.e + 4,
        y: clientRect.top - screenMatrix.f + 4,
        w: clientRect.width - 8,
        h: clientRect.height - 8,
      },
    };
    if (this.recent.size === 2) {
      this.recent.delete(this.recent.keys().next().value!);
    }
    this.recent.set(key, value);
    return value;
  }
}

// Only replaceable drag previews may wait. Commits, cancellations and tool or
// document transitions draw synchronously and supersede any queued preview.
export function previewQueue(
  paint: () => void,
  request: (cb: () => void) => number,
  cancel: (id: number) => void,
) {
  let pending: number | undefined;
  let generation = 0;
  function clear() {
    if (pending === undefined) {
      return;
    }
    generation++;
    cancel(pending);
    pending = undefined;
  }
  function schedule() {
    if (pending !== undefined) {
      return;
    }
    const ticket = ++generation;
    pending = request(() => {
      if (ticket !== generation || pending === undefined) {
        return;
      }
      pending = undefined;
      paint();
    });
  }
  return { clear, schedule };
}

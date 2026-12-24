import { inspector } from './input-lab';
// One owner for pointer capture and gesture completion across every canvas tool.
export class GestureController {
  private active: { pointerId: number; buttons: number; end: (cancel: boolean) => void } | null = null;
  readonly lab: ReturnType<typeof inspector>;
  constructor(private svg: SVGSVGElement | HTMLCanvasElement) {
    const events: Pick<GlobalEventHandlers, 'addEventListener'> = svg;
    this.lab = typeof location === 'undefined' || !('getScreenCTM' in svg) ? undefined : inspector(svg);
    // Reserve the first contact before the group, tool and handle listeners.
    svg.parentElement?.addEventListener(
      'pointerdown',
      (e) => {
        if (!(e.target instanceof Element) || !svg.contains(e.target)) {
          return;
        }
        // Reject a changed hit. Never redirect a press to a different object.
        const marker = '[data-slot],[data-handle],[data-geometry],[data-stack]';
        const original = e.target.closest(marker);
        if (
          e.isTrusted &&
          e.button === 0 &&
          original !==
            (svg.ownerDocument.elementFromPoint(e.clientX, e.clientY)?.closest(marker) ?? null)
        ) {
          this.lab?.state('Rejected stale hit', e.pointerId, false);
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        if (this.active && !this.owns(e.pointerId) && svg.contains(e.target as Node)) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
    // Loss can precede lostpointercapture. Cancel before any tool edits its draft.
    events.addEventListener(
      'pointermove',
      (e) => {
        if (
          this.owns(e.pointerId) &&
          (!(e.buttons & (this.active?.buttons ?? 1)) || !svg.hasPointerCapture(e.pointerId))
        ) {
          this.finish(
            true,
            e.buttons & (this.active?.buttons ?? 1) ? 'Capture lost' : 'Button released',
          );
          e.stopImmediatePropagation();
        }
      },
      true,
    );
    events.addEventListener(
      'pointerup',
      (e) => {
        if (this.owns(e.pointerId)) {
          this.finish(!svg.hasPointerCapture(e.pointerId), 'Capture lost');
        }
      },
      true,
    );
    events.addEventListener(
      'pointercancel',
      (e) => {
        if (this.owns(e.pointerId)) {
          this.cancel();
        }
      },
      true,
    );
    events.addEventListener('lostpointercapture', (e) => {
      if (this.owns(e.pointerId)) {
        this.finish(true, 'Capture lost');
      }
    });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && this.active) {
          e.preventDefault();
          this.cancel();
        }
      },
      true,
    );
    window.addEventListener('blur', () => this.cancel());
  }
  get busy() {
    return this.active !== null;
  }
  owns(pointerId: number) {
    return this.active?.pointerId === pointerId;
  }
  begin(pointerId: number, end: (cancel: boolean) => void, buttons = 1) {
    this.cancel();
    const owner = { pointerId, end, buttons };
    this.active = owner;
    try {
      this.svg.setPointerCapture(pointerId);
      if (this.svg.hasPointerCapture(pointerId)) {
        this.lab?.state('Dragging', pointerId, true);
        return;
      }
    } catch (error) {
      // The contact may have ended while selection and hit targets refreshed.
      if (this.active === owner) {
        this.cancel();
      }
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) {
        throw error;
      }
      return;
    }
    // A pointer without an active button can also fail silently.
    if (this.active === owner) {
      this.cancel();
    }
  }
  cancel() {
    this.finish(true);
  }
  finish(cancel = false, reason = 'Canceled') {
    const active = this.active;
    if (!active) {
      return;
    }
    this.active = null;
    this.lab?.state(cancel ? reason : 'Finished', active.pointerId, false);
    try {
      active.end(cancel);
    } finally {
      if (!this.owns(active.pointerId) && this.svg.hasPointerCapture(active.pointerId)) {
        this.svg.releasePointerCapture(active.pointerId);
      }
    }
  }
}

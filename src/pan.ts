import type { GestureController } from './gesture';

export function canvasPan(
  svg: SVGSVGElement | HTMLCanvasElement,
  gestures: GestureController,
  owner: () => object,
  frame: () => void,
  finishView: (cancelled: boolean) => void,
  available: () => boolean = () => true,
) {
  const events: Pick<GlobalEventHandlers, 'addEventListener'> = svg;
  const views = new WeakMap<object, { x: number; y: number }>();
  function center() {
    const document = owner();
    let pos = views.get(document);
    if (!pos) {
      pos = { x: 0, y: 0 };
      views.set(document, pos);
    }
    return pos;
  }
  let drag:
    | { pointerId: number; clientX: number; clientY: number; x: number; y: number; scale: number }
    | undefined;
  const parent = svg.parentElement!;
  parent.addEventListener(
    'pointerdown',
    (event) => {
      if (!(event.target instanceof Node) || !svg.contains(event.target) || event.button !== 1) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!available() || gestures.busy || !owner() || event.buttons !== 4) {
        return;
      }
      const scale =
        'getScreenCTM' in svg ? svg.getScreenCTM()?.a : svg.getBoundingClientRect().width / svg.width;
      if (!scale) {
        return;
      }
      const start = (drag = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        ...center(),
        scale,
      });
      svg.classList.add('panning');
      gestures.begin(
        event.pointerId,
        (cancel) => {
          drag = undefined;
          svg.classList.remove('panning');
          if (cancel) {
            center().x = start.x;
            center().y = start.y;
          }
          finishView(cancel);
        },
        4,
      );
    },
    true,
  );
  events.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      const pos = center();
      pos.x = drag.x - (event.clientX - drag.clientX) / drag.scale;
      pos.y = drag.y - (event.clientY - drag.clientY) / drag.scale;
      frame();
    },
    true,
  );
  events.addEventListener('auxclick', (e) => {
    if (e.button === 1) {
      e.preventDefault();
    }
  });
  return {
    center,
    reset() {
      gestures.finish();
      views.delete(owner());
    },
    anchor(mouse: DOMPoint, ratio: number, hull: { width: number; height: number }) {
      if (!('getScreenCTM' in svg)) {
        return;
      }
      const matrix = svg.getScreenCTM();
      if (!matrix) {
        return;
      }
      // The panel shift scales with the view box. Only the hull midpoint and pan offset stay fixed.
      const local = mouse.matrixTransform(matrix.inverse());
      const pos = center();
      pos.x += (local.x - hull.width / 2 - pos.x) * (1 - ratio);
      pos.y += (local.y - hull.height / 2 - pos.y) * (1 - ratio);
    },
  };
}

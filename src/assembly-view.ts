import { canvasPan } from './pan';
import { GestureController } from './gesture';

export function assemblyView(
  canvas: HTMLCanvasElement,
  available: () => boolean,
  scale: () => number,
  redraw: (scale: number) => void,
) {
  const capture = new GestureController(canvas);
  const paint = () => redraw(scale());
  // Moves paint immediately. Only rollback changes the view on release.
  const pan = canvasPan(
    canvas,
    capture,
    () => canvas,
    paint,
    (cancelled) => {
      if (cancelled) {
        paint();
      }
    },
    available,
  );
  let zoom = 1;
  const view = {
    get active() {
      return capture.busy;
    },
    get x() {
      return canvas.width / 2 - pan.center().x;
    },
    get y() {
      return canvas.height / 2 - pan.center().y;
    },
    get zoom() {
      return zoom;
    },
    reset() {
      capture.cancel();
      pan.reset();
      zoom = 1;
    },
  };
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (!available() || capture.busy || !event.deltaY) {
        return;
      }
      const next = Math.min(12, Math.max(0.25, zoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2)));
      if (next === zoom) {
        return;
      }
      const ratio = next / zoom;
      const offset = pan.center();
      offset.x += (event.offsetX - view.x) * (ratio - 1);
      offset.y += (event.offsetY - view.y) * (ratio - 1);
      zoom = next;
      redraw(scale() * ratio);
    },
    { passive: false },
  );
  return view;
}

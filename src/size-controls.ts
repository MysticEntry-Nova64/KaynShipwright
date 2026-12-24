import { setCaption } from './canvas-frame.ts';
import { setDisabled } from './control-state.ts';
import type { Hull } from './core';
export function scalePlan(width: number, height: number, percent: number) {
  const factor = percent / 100;
  if (!Number.isFinite(factor) || factor <= 0 || factor > 10) {
    return { error: 'Enter more than 0% and up to 1000%.' };
  }
  if (width * factor > 16384 || height * factor > 16384) {
    return { error: 'The new size exceeds 16,384 units.' };
  }
  return { factor, width: width * factor, height: height * factor };
}
const num = (n: number) => String(Number(n.toFixed(3)));
export function installSize(read: () => Hull) {
  const input = document.getElementById('scale') as HTMLInputElement;
  const button = document.getElementById('resize') as HTMLButtonElement;
  const hint = document.getElementById('sizeHint')!;
  const center = document.getElementById('centerValue')!;
  let last: Hull | undefined;
  function refresh() {
    const h = read();
    if (last !== h) {
      input.value = '100';
      last = h;
    }
    setCaption(center, h.center.map(num).join(', '));
    const p = scalePlan(h.width, h.height, input.valueAsNumber);
    if (input.getAttribute('aria-invalid') !== String(!!p.error)) {
      input.setAttribute('aria-invalid', String(!!p.error));
    }
    setDisabled(button, p.factor === undefined || p.factor === 1);
    setCaption(
      hint,
      p.factor === undefined
        ? p.error
        : p.factor === 1
          ? 'Current: ' + num(h.width) + ' × ' + num(h.height) + ' units'
          : 'New: ' + num(p.width) + ' × ' + num(p.height) + ' units',
    );
    return p.factor;
  }
  input.oninput = refresh;
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      button.click();
    }
  });
  return {
    refresh,
    reset: () => {
      input.value = '100';
      refresh();
    },
  };
}
export function installMarker(
  canvas: SVGSVGElement,
  read: () => Hull,
  viewport: import('./viewport').Viewport,
) {
  const button = document.getElementById('mass')!;
  let active = false;
  function draw() {
    const previous = canvas.querySelector('#centerMark');
    if (!active) {
      previous?.remove();
      return;
    }
    const h = read(),
      scale = viewport.read()?.scale;
    if (!scale) {
      return;
    }
    const transform = `translate(${h.center[0]} ${h.height - h.center[1]}) scale(${1 / scale})`;
    if (previous?.getAttribute('transform') === transform) {
      return;
    }
    previous?.remove();
    const g = document.createElementNS(canvas.namespaceURI!, 'g');
    g.id = 'centerMark';
    g.setAttribute('pointer-events', 'none');
    g.setAttribute(
      'transform',
      `translate(${h.center[0]} ${h.height - h.center[1]}) scale(${1 / scale})`,
    );
    g.setAttribute('role', 'img');
    g.setAttribute('aria-label', 'Hull center ' + h.center.map(num).join(', '));
    const cross = '<circle r="11"/><path d="M-23 0H-6M6 0H23M0 -23V-6M0 6V23"/>';
    g.innerHTML =
      '<g fill="none" stroke-linecap="round"><g stroke="#061923" stroke-width="5">' +
      cross +
      '</g><g stroke="#74ffea" stroke-width="2">' +
      cross +
      '</g></g><circle r="3" fill="#74ffea" stroke="#061923"/>';
    canvas.insertBefore(g, canvas.querySelector('.pickRing,[data-stack],#labelLeaders'));
  }
  function set(value: boolean) {
    active = value;
    button.setAttribute('aria-pressed', String(active));
    draw();
  }
  button.onclick = () => set(!active);
  return { draw, reset: () => set(false) };
}

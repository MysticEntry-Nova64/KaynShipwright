// Both callers have already transformed the context around the selected pivot.
let enabled = false;
if (typeof window !== 'undefined' && new URLSearchParams(location.search).has('input')) {
  window.addEventListener('lab-mode', (event) => {
    enabled = (event as CustomEvent).detail === 'overlay';
  });
}
export function axisProbe(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  angle: number,
  state: string,
) {
  if (!enabled) {
    return;
  }
  c.save();
  c.translate(x, y);
  for (const color of ['#ffda82', '#92cdff']) {
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(32, 0);
    c.lineTo(27, -4);
    c.moveTo(32, 0);
    c.lineTo(27, 4);
    c.stroke();
    c.rotate(-Math.PI / 2);
  }
  c.strokeStyle = '#c8acff';
  c.beginPath();
  c.arc(0, 0, 13, 0, Math.PI * 2);
  c.stroke();
  c.resetTransform();
  c.fillStyle = '#141822ed';
  c.fillRect(9, 9, 238, 29);
  c.fillStyle = '#ffdc90';
  c.font = 'bold 12px Segoe UI';
  c.fillText(
    state + '   ·   ' + angle.toFixed(1) + '°   ·   ' + Math.round(w) + ' × ' + Math.round(h) + ' px',
    19,
    28,
    218,
  );
  c.restore();
}

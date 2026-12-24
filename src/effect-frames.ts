// Limit passive damage animation. Camera and editor events still paint immediately.
export function effectFrames(draw: () => void) {
  const interval = 1000 / 60;
  let deadline = 0;
  let pending: number | undefined;
  function tick(timestamp: number) {
    pending = undefined;
    if (timestamp + 0.5 < deadline) {
      request();
      return;
    }
    // Preserve cadence at fractional refresh rates. Skip catch-up after a stall.
    deadline = (timestamp - deadline >= interval ? timestamp : deadline) + interval;
    draw();
  }
  function request() {
    pending ??= requestAnimationFrame(tick);
  }
  function stop() {
    if (pending !== undefined) {
      cancelAnimationFrame(pending);
      pending = undefined;
    }
  }
  return { request, stop };
}

// The first change is immediate. During rapid repeats, commit only the
// last requested zoom once the selector settles. No queued work after dismissal.
export function previewBurst<T>(apply: (value: T) => void, delay = 70, now = () => performance.now()) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = -Infinity;
  function cancel() {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    timer = undefined;
    last = -Infinity;
  }
  function request(value: T) {
    const time = now(),
      rapid = time - last < delay;
    cancel();
    last = time;
    if (!rapid) {
      apply(value);
    } else {
      timer = setTimeout(() => {
        cancel();
        apply(value);
      }, delay);
    }
  }
  return { request, cancel };
}

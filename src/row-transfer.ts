// Reuse only the last removed tail during rapid document changes.
// Delegated events read current IDs. No project, action or document is stored.
export function rowTransfer<T extends HTMLElement>() {
  let tail: T[] = [];
  let start = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function clear() {
    clearTimeout(timer);
    timer = undefined;
    tail = [];
  }
  function offer(rows: T[], count: number) {
    const extra = rows.length - count;
    if (extra <= 0) {
      return;
    }
    clear();
    if (extra < 96 || extra > 1536) {
      return;
    }
    start = count;
    tail = rows.slice(count);
    timer = setTimeout(clear, 1500);
  }
  function take(index: number) {
    const row = tail[index - start];
    if (row?.isConnected) {
      return undefined;
    }
    return row;
  }
  return { offer, take, clear };
}

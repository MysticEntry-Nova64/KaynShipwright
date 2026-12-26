// One brief handoff for a dense canvas. Only plain, unlabelled SVG groups
// with delegated interaction qualify. Never keep a project or a listener.
type Marker = { node: SVGElement; stamp: string };
export function markerTransfer() {
  const pending = new Map<string, Marker>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  function clear() {
    clearTimeout(timer);
    timer = undefined;
    pending.clear();
  }
  function offer(entries: Map<string, Marker>) {
    clear();
    for (const [key, entry] of entries) {
      const { node } = entry;
      if (
        !key.startsWith('g:[') ||
        !key.endsWith(']') ||
        entries.has(key + '#1') ||
        node.childElementCount !== 2 ||
        node.getAttribute('class') !== 'weapon-marker' ||
        node.firstElementChild?.getAttribute('stroke-width') !== '0.9' ||
        node.lastElementChild?.localName !== 'line'
      ) {
        continue;
      }
      if (pending.size >= 1536) {
        clear();
        return;
      }
      pending.set(key, entry);
    }
    if (pending.size) {
      timer = setTimeout(clear, 1500);
    }
  }
  function take(key: string, stamp: string) {
    const entry = pending.get(key);
    if (!entry || entry.stamp !== stamp || entry.node.parentNode) {
      return undefined;
    }
    pending.delete(key);
    entry.node.removeAttribute('data-grouped');
    entry.node.removeAttribute('aria-pressed');
    return entry;
  }
  return { offer, take, clear };
}

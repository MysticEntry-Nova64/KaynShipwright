// Store only transient navigation values. Never retain a list subtree or a project.
export function tabScroll(list: HTMLElement, search: HTMLInputElement) {
  let saved = new WeakMap<object, { top: number; query: string }>();
  let owner: object | undefined;
  let target = 0;
  let pending = false;
  let frame = 0;
  let position = 0;
  list.addEventListener('scroll', () => {
    if (!pending && list.clientHeight) {
      position = list.scrollTop;
    }
  });
  search.addEventListener('input', () => {
    pending = false;
  });
  function flush() {
    if (!pending || !list.clientHeight) {
      return;
    }
    list.scrollTop = target;
    position = list.scrollTop;
    pending = false;
  }
  return {
    activate(next: object) {
      if (owner === next) {
        return false;
      }
      if (owner) {
        saved.set(owner, {
          top: pending ? target : list.clientHeight ? list.scrollTop : position,
          query: search.value,
        });
      }
      owner = next;
      const state = saved.get(next);
      const query = state?.query ?? '';
      const changed = query !== search.value;
      search.value = query;
      target = state?.top ?? 0;
      pending = true;
      return changed;
    },
    restore() {
      if (!pending) {
        return;
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(flush);
    },
    reset() {
      position = 0;
      saved = new WeakMap();
      pending = false;
      cancelAnimationFrame(frame);
    },
  };
}

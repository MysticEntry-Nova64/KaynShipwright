import type { Project } from './core';

// The compact picker is a projection of the current list, never a project cache.
export function mountOptions(select: HTMLSelectElement) {
  let options: HTMLOptionElement[] = [];
  return (slots: Project['hull']['weaponSlots']) => {
    const rebuild = options.length !== slots.length;
    if (rebuild) {
      options = slots.map(() => document.createElement('option'));
    }
    slots.forEach(({ id, type, size }, i) => {
      const option = options[i];
      const label =
        id +
        ' · ' +
        (type === 'SYSTEM' ? 'system emitter' : size.toLowerCase() + ' ' + type.toLowerCase());
      if (option.value !== id) {
        option.value = id;
      }
      if (option.textContent !== label) {
        option.textContent = label;
      }
    });
    if (rebuild) {
      select.replaceChildren(...options);
    }
  };
}

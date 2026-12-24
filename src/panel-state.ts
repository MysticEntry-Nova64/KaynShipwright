export type Panels = { tools: boolean; inspector: boolean };
const key = 'shipwright.panels.v1';
const legacy = 'shipwright.studio.layout.v1';

export function readPanels(storage: Pick<Storage, 'getItem'>): Panels {
  const defaults = { tools: true, inspector: true };
  try {
    const raw = storage.getItem(key);
    if (raw === null) {
      return { ...defaults, tools: storage.getItem(legacy) !== 'focus' };
    }
    const state = JSON.parse(raw);
    return {
      tools: typeof state?.tools === 'boolean' ? state.tools : true,
      inspector: typeof state?.inspector === 'boolean' ? state.inspector : true,
    };
  } catch {
    return defaults;
  }
}
export function loadPanels(): Panels {
  if (window.location.hash === '#show-panels') {
    return { tools: true, inspector: true };
  }
  try {
    return readPanels(window.localStorage);
  } catch {
    return { tools: true, inspector: true };
  }
}
export function savePanels(state: Panels): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    localStorage.removeItem(legacy);
    return true;
  } catch {
    return false;
  }
}

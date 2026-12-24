import { steps, stepFor } from './steps.ts';
import { validScale, densities, displayLayout, setRootPreference } from './interface-layout.ts';
export const themes = [
  { id: 'harbor', name: 'Harbor', hint: 'Deep navy · turquoise' },
  { id: 'graphite', name: 'Graphite', hint: 'Charcoal · amber' },
  { id: 'folio', name: 'Folio', hint: 'Warm paper · teal' },
] as const;
export const defaults = {
  theme: 'graphite',
  scale: 100,
  density: 'standard',
  grid: 'standard',
  motion: 'system',
  tips: 'normal',
  step: 1,
};
export type Preferences = typeof defaults;
export const key = 'shipwright.preferences';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
export function load(s: Store): Preferences {
  const fallback = { ...defaults };
  try {
    fallback.step = stepFor(s.getItem('shipwright.nudge.1'));
    const v = JSON.parse(s.getItem(key) ?? 'null');
    if (!v || v.version !== 1) {
      return fallback;
    }
    return {
      scale: validScale(v.scale),
      density: densities.includes(v.density) ? v.density : defaults.density,
      theme: themes.some((t) => t.id === v.theme) ? v.theme : defaults.theme,
      grid: ['soft', 'standard', 'strong'].includes(v.grid) ? v.grid : defaults.grid,
      motion: v.motion === 'reduce' ? 'reduce' : 'system',
      tips: ['quick', 'normal', 'slow', 'off'].includes(v.tips) ? v.tips : 'normal',
      step: steps.includes(v.step) ? v.step : fallback.step,
    };
  } catch {
    return fallback;
  }
}
export function read() {
  try {
    return load(localStorage);
  } catch {
    return { ...defaults };
  }
}
export function save(s: Store, p: Preferences) {
  const raw = s.getItem(key);
  let old;
  try {
    old = JSON.parse(raw ?? 'null');
  } catch {
    // Malformed JSON has no readable version. Replace it on this explicit save.
  }
  if (old?.version > 1) {
    throw Error('Newer preferences');
  }
  s.setItem(key, JSON.stringify({ ...p, version: 1 }));
}
export function present(p: Preferences) {
  displayLayout(p.scale, p.density);
  setRootPreference('theme', p.theme);
  setRootPreference('grid', p.grid);
  setRootPreference('motion', p.motion);
  setRootPreference('tips', p.tips);
}

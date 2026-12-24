export const limits = {
  integrity: [1, 100000, 6000],
  plating: [0, 5000, 400],
  fluxPool: [1, 100000, 2000],
  cooling: [0, 5000, 100],
} as const;
export type Durability = { integrity?: number; plating?: number; fluxPool?: number; cooling?: number };
export function durability(p: Durability) {
  const get = (k: keyof Durability) => {
    const [min, max, base] = limits[k],
      v = p[k] === undefined ? base : p[k];
    if (!Number.isInteger(v) || v < min || v > max) {
      throw Error(k + ' requires a whole number from ' + min + ' to ' + max + '.');
    }
    return v;
  };
  get('fluxPool');
  get('cooling');
  return { hitpoints: get('integrity'), 'armor rating': get('plating') };
}

export function sectionFlux(p: Durability) {
  durability(p);
  return {
    'max flux': p.fluxPool ?? limits.fluxPool[2],
    'flux dissipation': p.cooling ?? limits.cooling[2],
  };
}

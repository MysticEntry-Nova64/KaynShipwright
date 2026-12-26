import type { Project } from './core.ts';
export const cloakHint =
  'Temporarily shifts the ship into phase space, allowing attacks to pass through it. High hard flux can restrict movement through other ships.';
export const systems = {
  ammofeed: [
    'Accelerated Ammo Feeder',
    'At full effect, doubles ballistic rate of fire and halves ballistic flux per shot. Energy and missile weapons do not receive this boost.',
  ],
  lidararray: [
    'Lidar Array',
    'Rotating dishes signal activation. Eligible non-beam hardpoints gain range and fire faster. Turrets and beams stand down during activation.',
  ],
  canister_flak: [
    'Canister Flak',
    'Uses dedicated SYSTEM points. Choose the ship system or defense slot, then review the emitter layout.',
  ],
  displacer: [
    'Phase Skimmer',
    'Jumps a short distance along your direction of travel. Uses one charge.',
  ],
  burndrive: ['Burn Drive', 'Accelerates the ship forward.'],
  maneuveringjets: ['Maneuvering Jets', 'Temporarily improves speed and handling.'],
  plasmajets: ['Plasma Jets', 'A short burst of maneuverability.'],
  temporalshell: ['Temporal Shell', 'Accelerates local time for the ship.'],
} as const;
export type SystemId = keyof typeof systems;
export type Special =
  { id: 'phasecloak'; cost: number; upkeep: number } | { id: 'damper' | 'canister_flak' };
export const specials = {
  canister_flak: 'Canister Flak',
  phasecloak: 'Phase Cloak',
  damper: 'Damper Field',
};
export function systemError(p: Project) {
  if (
    p?.unmappedSystems !== undefined &&
    (!Array.isArray(p.unmappedSystems) ||
      p.unmappedSystems.length > 2 ||
      p.unmappedSystems.some((s) => typeof s !== 'string' || s.length > 200))
  ) {
    return 'Invalid source system metadata.';
  }
  if (
    p?.lidarTrialId !== undefined &&
    (typeof p.lidarTrialId !== 'string' || !p.lidarTrialId.trim() || p.lidarTrialId.length > 200)
  ) {
    return 'Invalid trial fitting ID.';
  }
  const id = p?.systemId,
    d = p?.specialDefense;
  if (id !== undefined && (typeof id !== 'string' || !Object.hasOwn(systems, id))) {
    return 'Choose a supported ship system.';
  }
  if (d === undefined) {
    return;
  }
  if (!d || typeof d.id !== 'string' || !Object.hasOwn(specials, d.id)) {
    return 'Choose a supported special defense.';
  }
  if (p.defense) {
    return 'Use either a shield or a special defense.';
  }
  if (
    d.id === 'phasecloak' &&
    ![d.cost, d.upkeep].every((x) => Number.isFinite(x) && x >= 0 && x <= 1)
  ) {
    return 'Enter phase costs from 0 to 100%.';
  }

  return undefined;
}
export function systemFields(p: Project) {
  const error = systemError(p);
  if (error) {
    throw Error(error);
  }
  const d = p.specialDefense;
  return {
    'system id': p.systemId ?? '',
    ...(d
      ? {
          'shield type': 'PHASE',
          'defense id': d.id,
          'phase cost': d.id === 'phasecloak' ? d.cost : '',
          'phase upkeep': d.id === 'phasecloak' ? d.upkeep : '',
        }
      : {}),
  };
}
export function readSystems(p: Project, row: (k: string) => string) {
  const id = row('system id');
  if (Object.hasOwn(systems, id)) {
    p.systemId = id as SystemId;
  }
  if (row('shield type') !== 'PHASE') {
    return;
  }
  const defense = row('defense id');
  if (defense === 'damper' || defense === 'canister_flak') {
    p.specialDefense = { id: defense };
  }
  if (defense === 'phasecloak' && row('phase cost') && row('phase upkeep')) {
    const specialDefense: Special = {
      id: defense,
      cost: Number(row('phase cost')),
      upkeep: Number(row('phase upkeep')),
    };
    if (!systemError({ ...p, specialDefense })) {
      p.specialDefense = specialDefense;
    }
  }
}

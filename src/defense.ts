import type { Project, Point } from './core.ts';
export interface Defense {
  type: 'FRONT' | 'OMNI';
  arc: number;
  efficiency: number;
  upkeep: number;
}
export function defenseError(d: Defense | undefined, r: number) {
  if (d === undefined) {
    return;
  }
  if (!d || !['FRONT', 'OMNI'].includes(d.type)) {
    return 'Choose Front or Omni.';
  }
  if (!(r > 0)) {
    return 'Set a positive shield radius first.';
  }
  if (!Number.isInteger(d.arc) || d.arc < 1 || d.arc > 360) {
    return 'Coverage must be a whole number from 1 to 360°.';
  }
  if (!Number.isFinite(d.efficiency) || d.efficiency < 0.01 || d.efficiency > 10) {
    return 'Use shield efficiency from 0.01 to 10.';
  }
  if (!Number.isFinite(d.upkeep) || d.upkeep < 0 || d.upkeep > 10) {
    return 'Use shield upkeep from 0 to 10.';
  }

  return undefined;
}
export function arcPath([x, y]: Point, r: number, arc: number, bearing: number) {
  const point = (a: number) =>
    [x + r * Math.sin((a * Math.PI) / 180), y - r * Math.cos((a * Math.PI) / 180)].join(' ');
  if (arc === 360) {
    return (
      'M ' +
      point(0) +
      ' A ' +
      r +
      ' ' +
      r +
      ' 0 1 1 ' +
      point(180) +
      ' A ' +
      r +
      ' ' +
      r +
      ' 0 1 1 ' +
      point(0)
    );
  }
  return (
    'M ' +
    point(bearing - arc / 2) +
    ' A ' +
    r +
    ' ' +
    r +
    ' 0 ' +
    Number(arc > 180) +
    ' 1 ' +
    point(bearing + arc / 2)
  );
}
export function setEmitter(p: Project, type: string) {
  if (!type) {
    delete p.defense;
    return;
  }
  if (!p.hull.shieldRadius) {
    p.hull.shieldRadius = Math.ceil(Math.max(p.hull.width, p.hull.height) / 2);
  }
  delete p.specialDefense;
  p.defense = { arc: 180, efficiency: 1, upkeep: 0.4, ...p.defense, type: type as Defense['type'] };
}

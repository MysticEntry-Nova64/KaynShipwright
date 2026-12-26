import type { Motion } from './lead.ts';
export const separation = (bearing: number, axis: number) =>
  ((((bearing - axis) % 360) + 540) % 360) - 180;
export function tracking(
  position: Motion,
  velocity: Motion,
  axis: number,
  arc: number,
  aim: number,
  rate: number,
) {
  const { forward, port } = position;
  const radius2 = forward ** 2 + port ** 2;
  if (!radius2 || rate <= 0) {
    return 'Tracking unknown at this origin or turn rate.';
  }
  const cross = forward * velocity.port - port * velocity.forward;
  const speed = (Math.abs(cross) * 180) / Math.PI / radius2;
  const bearing = (Math.atan2(port, forward) * 180) / Math.PI;
  const margin = arc / 2 - Math.abs(separation(aim, axis));
  let exit = Infinity;
  if (arc < 360 && Math.abs(separation(bearing, axis)) <= arc / 2 && cross !== 0) {
    const edge = ((axis + (Math.sign(cross) * arc) / 2) * Math.PI) / 180;
    const sin = Math.sin(edge),
      cos = Math.cos(edge);
    const denom = velocity.port * cos - velocity.forward * sin;
    if (denom * Math.sign(cross) > 0) {
      exit = Math.max(0, (forward * sin - port * cos) / denom);
    }
  }
  const slew = Math.abs(separation(aim, axis)) / rate;
  return [
    'Turn ' + rate.toFixed(2) + '°/s · Target ' + speed.toFixed(1) + '°/s',
    margin < -1e-6
      ? 'Lead exceeds arc by ' + (-margin).toFixed(1) + '° · Review orientation.'
      : 'From rest on axis to this aim: ' + slew.toFixed(2) + ' s',
    speed > rate ? 'Target currently turns across the sight faster than the mount.' : '',
    Number.isFinite(exit)
      ? 'Center leaves arc in ' +
        exit.toFixed(2) +
        ' s' +
        (slew > exit && margin >= 0 ? ' · May leave before alignment.' : '')
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

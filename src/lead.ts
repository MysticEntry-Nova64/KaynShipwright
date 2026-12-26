import { tracking } from './tracking.ts';
export type Motion = { forward: number; port: number };
const speeds = new Map([
  ['heavyneedler', 1200],
  ['chaingun', 800],
  ['heavymauler', 900],
  ['lightac', 800],
  ['heavyac', 800],
]);
export function intercept(offset: Motion, velocity: Motion, speed: number) {
  const { forward, port } = offset;
  const a = velocity.forward ** 2 + velocity.port ** 2 - speed ** 2;
  const b = forward * velocity.forward + port * velocity.port;
  const c = forward ** 2 + port ** 2;
  const disc = b * b - a * c;
  if (!Number.isFinite(disc) || disc < 0 || !(speed > 0)) {
    return null;
  }
  if (c === 0) {
    return 0;
  }
  const root = Math.sqrt(disc);
  if (b < 0) {
    return c / (root - b);
  }
  return a < 0 ? (-b - root) / a : null;
}
export function leadFor(
  id: string,
  offset: Motion,
  velocity: Motion,
  range: number,
  angle: number,
  arc: number,
  mount?: string,
  turn = 1,
) {
  const speed = speeds.get(id);
  if (!speed) {
    return { text: 'Lead unavailable for this weapon.' };
  }
  const time = intercept(offset, velocity, speed);
  if (time === null) {
    return { text: 'No forward-time intercept.' };
  }
  const forward = velocity.forward * time,
    port = velocity.port * time;
  const aim = (Math.atan2(offset.port + port, offset.forward + forward) * 180) / Math.PI;
  const outside = Math.abs(((((aim - angle) % 360) + 540) % 360) - 180) > arc / 2 + 1e-6;
  return {
    tracking:
      id === 'heavyneedler' && mount
        ? tracking(offset, velocity, angle, arc, aim, (mount === 'HARDPOINT' ? 3.75 : 15) * turn) +
          (mount === 'TURRET'
            ? '\nFiring estimate. In RC10 this turret also reported 75°/s while idle.'
            : '')
        : undefined,
    forward,
    port,
    text:
      'Lead ' +
      time.toFixed(2) +
      ' s · ' +
      aim.toFixed(1) +
      '°' +
      (outside ? ' · Outside arc' : '') +
      (speed * time > range ? ' · Beyond range' : ''),
  };
}

import { intersectsPath, type firingPlan, type Obstacle } from './firing.ts';
type Plan = ReturnType<typeof firingPlan>;
type PathRow = Extract<Plan['rows'][number], { problem: null }>;
export function pathState(row: PathRow, plan: Plan, radius: number, friend: Obstacle | null) {
  const dx = plan.port - row.left,
    dy = plan.forward - row.bow;
  const angle = (Math.atan2(dx, dy) * 180) / Math.PI;
  const offset = ((((angle - row.angle) % 360) + 540) % 360) - 180;
  const over = (Math.max(0, Math.abs(offset) - row.arc / 2) * Math.PI) / 180;
  const length = Math.min(row.range, Math.max(0, row.gap * Math.cos(over)));
  const edge = Math.hypot(row.gap * Math.sin(over), row.gap * Math.cos(over) - length);
  const fraction = row.gap ? Math.min(1, Math.max(0, row.gap - radius) / row.gap) : 0;
  const crosses =
    !!friend &&
    fraction > 0 &&
    intersectsPath(row, { forward: row.bow + dy * fraction, port: row.left + dx * fraction }, friend);
  const center = !row.beyond && !row.outside;
  const rim = !center && edge <= radius + 1e-6;
  return {
    center,
    rim,
    crosses,
    status: rim
      ? 'Edge only'
      : row.outside
        ? 'Outside arc'
        : row.beyond
          ? 'Beyond range'
          : crosses
            ? 'Friendly crossing'
            : 'Within arc and range',
  };
}
export function polarTarget(forward: number, port: number) {
  return {
    distance: Math.min(50000, Math.round(Math.hypot(forward, port))),
    bearing: Math.round((Math.atan2(port, forward) * 180) / Math.PI),
  };
}

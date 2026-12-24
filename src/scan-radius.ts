import type { Project } from './core.ts';
type Shape = Pick<Project['hull'], 'collisionRadius' | 'shieldRadius' | 'shieldCenter' | 'bounds'>;

// Geometry only. A nonzero shield circle can be configured even on an inactive shield.
export function coverage(h: Shape) {
  const { bounds, shieldRadius, shieldCenter, collisionRadius: current } = h;
  if (
    !Array.isArray(bounds) ||
    bounds.length % 2 ||
    !Array.isArray(shieldCenter) ||
    shieldCenter.length !== 2 ||
    ![current, shieldRadius, ...shieldCenter].every(Number.isFinite) ||
    current < 0 ||
    shieldRadius < 0
  ) {
    return;
  }
  let hull = 0;
  for (let i = 0; i < bounds.length; i += 2) {
    if (!Number.isFinite(bounds[i]) || !Number.isFinite(bounds[i + 1])) {
      return;
    }
    hull = Math.max(hull, Math.hypot(bounds[i], bounds[i + 1]));
  }
  const shield = shieldRadius > 0 ? Math.hypot(shieldCenter[0], shieldCenter[1]) + shieldRadius : 0;
  const required = Math.max(hull, shield);
  if (!Number.isFinite(required)) {
    return;
  }
  const outsideHull = hull > current,
    outsideShield = shield > current;
  const recommendation =
    required > Number.MAX_SAFE_INTEGER / 10
      ? required
      : Math.max(required, Math.ceil(required * 10) / 10);
  const warning =
    outsideHull && outsideShield
      ? 'Hull outline and shield extend beyond the collision scan radius.'
      : outsideHull
        ? 'Hull outline extends beyond the collision scan radius.'
        : outsideShield
          ? 'Shield extends beyond the collision scan radius.'
          : '';
  return {
    current,
    required,
    recommendation,
    warning,
    outsideHull,
    outsideShield,
    hull,
    shield,
    hasBounds: bounds.length >= 6,
  };
}
// Supported shield conversions change arc and speed, not radial reach.
// Full circle is conservative even for a fixed arc. Legacy layouts can use external stats.
export function scanFor(p: Project) {
  const inactive = !!p.specialDefense;
  const c = coverage(inactive ? { ...p.hull, shieldRadius: 0 } : p.hull);
  if (!c) {
    return;
  }
  const consequence = c.outsideShield
    ? (p.defense ? 'Attacks may' : 'If a shield is active, attacks may') +
      ' cross the visible shield edge before registering. Review the collision scan radius or use Fit.'
    : '';
  return { ...c, inactive, consequence, warning: [c.warning, consequence].filter(Boolean).join(' ') };
}
export function fitScan(p: Project) {
  const check = scanFor(p);
  if (!check || !check.warning) {
    return false;
  }
  p.hull.collisionRadius = check.recommendation;
  return true;
}

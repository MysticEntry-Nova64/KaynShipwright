// Shares represent design intent. Exhaust size is decorative.
export function drivePreview(
  b: Record<'max speed' | 'acceleration' | 'max burn', number>,
  available: number,
) {
  if (!Number.isInteger(available) || available < 0 || available > 100) {
    throw Error('Invalid propulsion share.');
  }
  const factor = Math.max(20, available) / 100;
  return {
    'max speed': b['max speed'] * factor,
    acceleration: b.acceleration * factor,
    'max burn': Math.max(1, Math.round(b['max burn'] * factor)),
  };
}

declare const angleUnit: unique symbol;
type Radians = number & { readonly [angleUnit]: 'rad' };
type Degrees = number & { readonly [angleUnit]: 'deg' };
// Screen axes for rotation, hull axes (+Y up) for stored offsets.
export const radians = (pose: { angle?: number }) => (((pose.angle ?? 0) * Math.PI) / 180) as Radians;
export const degrees = (angleDeg: number) =>
  ((Math.round((((angleDeg % 360) + 360) % 360) * 10) / 10) % 360) as Degrees;
export function rotate(offsetX: number, offsetY: number, angleRad: Radians) {
  const cosine = Math.cos(angleRad),
    sine = Math.sin(angleRad);
  return [offsetX * cosine - offsetY * sine, offsetX * sine + offsetY * cosine];
}
export function turn(
  initialDeg: number,
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
) {
  if (Math.hypot(startX, startY) < 8) {
    return degrees(initialDeg + currentX - startX);
  }
  if (Math.hypot(currentX, currentY) < 4) {
    return;
  }
  return degrees(
    initialDeg + ((Math.atan2(currentY, currentX) - Math.atan2(startY, startX)) * 180) / Math.PI,
  );
}
export type Frame = { width: number; height: number; center: number[] };
export type Pose = { x: number; y: number; angle?: number; scale?: number };
export function extent(frame: Frame, pose: Pose) {
  let halfWidth = 0,
    halfHeight = 0;
  for (const x of [-frame.center[0], frame.width - frame.center[0]]) {
    for (const y of [frame.center[1] - frame.height, frame.center[1]]) {
      const [rotatedX, rotatedY] = rotate(x, y, radians(pose));
      halfWidth = Math.max(halfWidth, Math.abs(pose.x + rotatedX * (pose.scale ?? 1)));
      halfHeight = Math.max(halfHeight, Math.abs(-pose.y + rotatedY * (pose.scale ?? 1)));
    }
  }
  return [halfWidth, halfHeight];
}
export function contains(
  x: number,
  y: number,
  angleRad: Radians,
  left: number,
  top: number,
  width: number,
  height: number,
) {
  const [localX, localY] = rotate(x, y, -angleRad as Radians);
  return localX >= left && localX <= left + width && localY >= top && localY <= top + height;
}

declare const space: unique symbol;
type Coordinates<Frame extends string> = [number, number] & { readonly [space]: Frame };
export type HullPoint = Coordinates<'forward-port'>;
export type ImagePoint = Coordinates<'image-pixels'>;
type HullLocation = readonly [number, number, ...number[]] & { readonly [space]: 'forward-port' };
type HullFrame = { readonly height: number; readonly center: readonly number[] };

export function isHullLocation(value: unknown): value is HullLocation {
  return finitePairs(value);
}
export function hullToImage(frame: HullFrame, positions: HullLocation, offset = 0): ImagePoint {
  if (!Number.isInteger(offset) || offset < 0 || offset % 2 || offset + 1 >= positions.length) {
    throw new RangeError('Expected the start of a hull coordinate pair.');
  }
  const forward = positions[offset],
    port = positions[offset + 1];
  return [frame.center[0] - port, frame.height - frame.center[1] - forward] as ImagePoint;
}
export function imageToHull(frame: HullFrame, [imageX, imageY]: ImagePoint): HullPoint {
  return [frame.height - frame.center[1] - imageY, frame.center[0] - imageX] as HullPoint;
}

// Files and older callers carry unbranded tuples. Inspect every index, including holes.
export function finitePairs(value: unknown, minimum = 2, maximum = 8192): value is number[] {
  if (
    !Array.isArray(value) ||
    value.length < minimum ||
    value.length > maximum ||
    value.length % 2 !== 0
  ) {
    return false;
  }
  for (let index = 0; index < value.length; index++) {
    if (!Number.isFinite(value[index])) {
      return false;
    }
  }
  return true;
}
export function readHullLocation(value: unknown): HullLocation {
  if (!isHullLocation(value)) {
    throw new TypeError('Expected finite forward and port coordinate pairs.');
  }
  // Grouped slots share storage. The default offset selects the leading pair.
  return value;
}
export function readImagePoint(value: unknown): ImagePoint {
  if (!finitePairs(value, 2, 2)) {
    throw new TypeError('Expected a finite image coordinate pair.');
  }
  return value as ImagePoint;
}

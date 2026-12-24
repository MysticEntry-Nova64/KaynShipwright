import type { Project } from './core';
import type { Frame } from './transforms';
export type Doc = { id: string; project: Project };
export type Picture = { image: string; hull: Frame & { hullName: string } };
export type Layer = {
  source: string;
  png?: Picture;
  x: number;
  y: number;
  scale: number;
  angle: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
};
export type Stack = { shown: boolean; layers: Layer[] };
export const fresh = (source: string): Layer => ({
  source,
  x: 0,
  y: 0,
  scale: 1,
  angle: 0,
  opacity: 48,
  visible: true,
  locked: false,
});
export const maxBytes = 12 * 1024 * 1024;
export const validSize = (w: number, h: number) =>
  Number.isInteger(w) &&
  Number.isInteger(h) &&
  w > 0 &&
  h > 0 &&
  w <= 8192 &&
  h <= 8192 &&
  w * h <= 16000000;
export function pngSize(bytes: Uint8Array) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length < 33 ||
    data.getUint32(0) !== 0x89504e47 ||
    data.getUint32(4) !== 0x0d0a1a0a ||
    data.getUint32(12) !== 0x49484452
  ) {
    return;
  }
  const w = data.getUint32(16),
    h = data.getUint32(20);
  if (validSize(w, h)) {
    return [w, h];
  }

  return undefined;
}
export function geometry(base: Frame, ref: Frame, p: Layer) {
  const cx = base.center[0] + p.x,
    cy = base.height - base.center[1] - p.y;
  return {
    x: cx - ref.center[0] * p.scale,
    y: cy - (ref.height - ref.center[1]) * p.scale,
    width: ref.width * p.scale,
    height: ref.height * p.scale,
    transform: 'rotate(' + p.angle + ' ' + cx + ' ' + cy + ')',
  };
}
export function recover(raw: unknown, ids: string[]) {
  const stacks = new Map<string, Stack>();
  let bytes = 0,
    pixels = 0;
  if (Array.isArray(raw)) {
    for (const item of raw.slice(0, 16)) {
      if (!item || !ids.includes(item.owner) || !Array.isArray(item.layers) || stacks.has(item.owner)) {
        continue;
      }
      const layers: Layer[] = [];
      for (const p of item.layers.slice(0, 16)) {
        if (
          !p ||
          ![p.x, p.y, p.scale, p.angle, p.opacity].every(Number.isFinite) ||
          Math.max(Math.abs(p.x), Math.abs(p.y)) > 9999 ||
          p.scale < 0.01 ||
          p.scale > 10 ||
          p.angle < 0 ||
          p.angle >= 360 ||
          p.opacity < 1 ||
          p.opacity > 100 ||
          typeof p.visible !== 'boolean' ||
          typeof p.locked !== 'boolean'
        ) {
          continue;
        }
        const layer: Layer = {
          source: p.source,
          x: p.x,
          y: p.y,
          angle: p.angle,
          scale: p.scale,
          opacity: p.opacity,
          visible: p.visible,
          locked: p.locked,
        };
        if (p.source === '') {
          const image = p.png?.image,
            hull = p.png?.hull;
          if (
            typeof image !== 'string' ||
            image.length + bytes > maxBytes ||
            !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(image) ||
            typeof hull?.hullName !== 'string'
          ) {
            continue;
          }
          let size;
          try {
            size = pngSize(Uint8Array.from(atob(image.slice(22, 70)), (c) => c.charCodeAt(0)));
          } catch {
            continue;
          }
          if (!size || pixels + size[0] * size[1] > 32000000) {
            continue;
          }
          const [width, height] = size;
          bytes += image.length;
          pixels += width * height;
          layer.png = {
            image,
            hull: {
              width,
              height,
              center: [width / 2, height / 2],
              hullName: hull.hullName.slice(0, 100),
            },
          };
        } else if (!ids.includes(p.source) || p.source === item.owner) {
          continue;
        }
        layers.push(layer);
      }
      stacks.set(item.owner, { shown: item.shown !== false, layers });
    }
  }
  return stacks;
}

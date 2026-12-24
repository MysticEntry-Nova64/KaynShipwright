// A valid shared pixel drops the sprite without creating Chromium broken-image fallback nodes.
const retiredPixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// Keep model/history lifetimes independent of temporary drawing surfaces.
export function retainImages(images: Map<string, HTMLImageElement>, active: Set<string>) {
  for (const [url, image] of images) {
    if (active.has(url)) {
      continue;
    }
    image.onload = image.onerror = null;
    // Each viewer owns its Image elements. Keep project data and live sprites untouched.
    image.src = retiredPixel;
    images.delete(url);
  }
}
export function releaseSurface(canvas: HTMLCanvasElement, images: Map<string, HTMLImageElement>) {
  retainImages(images, new Set());
  canvas.width = canvas.height = 0;
}
export function sizeSurface(canvas: HTMLCanvasElement) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h || (canvas.width === w && canvas.height === h)) {
    return false;
  }
  if (canvas.width !== w) {
    canvas.width = w;
  }
  if (canvas.height !== h) {
    canvas.height = h;
  }
  return true;
}

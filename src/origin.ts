import { clone, validate, type Project, type Point } from './core.ts';

export function relocate(p: Project, xy: Point, pin = true) {
  const h = clone(p.hull);
  if (!xy.every(Number.isFinite) || xy[0] < 0 || xy[0] > h.width || xy[1] < 0 || xy[1] > h.height) {
    throw Error('Choose a center inside the sprite.');
  }
  const dx = xy[0] - h.center[0],
    dy = xy[1] - h.center[1];
  function shift(a: number[]) {
    for (let i = 0; i < a.length; i += 2) {
      a[i] -= dy;
      a[i + 1] += dx;
    }
  }
  if (pin) {
    shift(h.bounds);
    shift(h.shieldCenter);
    for (const s of h.weaponSlots) {
      shift(s.locations);
    }
    for (const e of h.engineSlots) {
      shift(e.location);
    }
  }
  h.center = [...xy];
  const errors = validate({ ...p, hull: h }).errors;
  if (errors.length) {
    throw Error(errors[0]);
  }
  return h;
}

export function installOrigin(read: () => Project, apply: (p: Project) => void) {
  return () => {
    const box = document.createElement('dialog');
    box.id = 'pivot';
    box.setAttribute('aria-labelledby', 'pivotTitle');
    box.innerHTML = `<div class="comparisonHeader"><h2 id="pivotTitle">Move hull center</h2><button id="dismissPivot">Cancel</button></div>
 <div class="originGrid"><canvas aria-label="Hull preview. Drag or use coordinates." width="360" height="420"></canvas>
 <div><p>Drag the crosshair to move the point the ship rotates around. Distances start at the bottom left.</p>
 <div class="row"><label>X · from left<input id="ox" type="number" step="any"></label><label>Y · from bottom<input id="oy" type="number" step="any"></label></div>
 <button id="mid">Center on image</button><button id="ink">Center on visible artwork</button>
 <button id="restorePivot">Undo preview changes</button>
 <label class="check"><input id="pinned" type="checkbox" checked> Keep objects in place on the artwork</label>
 <p class="hint">The purple circle shows the collision scan radius around the rotation point. Gold dots mark the hull outline. Check coverage after moving the center.</p>
 <p id="pivotMsg" role="status"></p><button class="primary" id="acceptPivot">Apply center</button></div></div>`;
    document.body.append(box);
    const get = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
      box.querySelector<T>('#' + id)!;
    const c = box.querySelector('canvas')!,
      g = c.getContext('2d')!,
      x = get<HTMLInputElement>('ox'),
      y = get<HTMLInputElement>('oy'),
      pin = get<HTMLInputElement>('pinned');
    const message = get('pivotMsg'),
      ok = get('acceptPivot');
    get('dismissPivot').onclick = () => box.close();
    const p = read(),
      h = p.hull,
      img = new Image(),
      w = h.width,
      t = h.height;
    const k = Math.min(328 / w, 388 / t),
      a = (360 - w * k) / 2,
      b = (420 - t * k) / 2;
    const coords = (): Point => [x.valueAsNumber, y.valueAsNumber];
    function paint() {
      const [u, v] = coords();
      ok.disabled = true;
      message.textContent = '';
      g.clearRect(0, 0, 360, 420);
      if (img.naturalWidth) {
        g.drawImage(img, a, b, w * k, t * k);
      }
      if (!Number.isFinite(u + v) || u < 0 || u > w || v < 0 || v > t) {
        message.textContent = 'Choose a point inside the image.';
        return;
      }
      const cx = a + u * k,
        cy = b + (t - v) * k;
      g.strokeStyle = '#dc98e8';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(cx, cy, h.collisionRadius * k, 0, 2 * Math.PI);
      g.stroke();
      g.fillStyle = '#ffcf73';
      for (let i = 0; i < h.bounds.length; i += 2) {
        const [sx, sy] = pin.checked ? h.center : [u, v];
        g.fillRect(a + (sx - h.bounds[i + 1]) * k - 2, b + (t - sy - h.bounds[i]) * k - 2, 4, 4);
      }
      for (const [color, line] of [
        ['#061019', 5],
        ['#75e6d8', 2],
      ] as const) {
        g.strokeStyle = color;
        g.lineWidth = line;
        g.beginPath();
        g.arc(cx, cy, 8, 0, 2 * Math.PI);
        g.moveTo(cx - 19, cy);
        g.lineTo(cx + 19, cy);
        g.moveTo(cx, cy - 19);
        g.lineTo(cx, cy + 19);
        g.stroke();
      }
      ok.disabled = !img.naturalWidth || (u === h.center[0] && v === h.center[1]);
    }
    function set(u: number, v: number) {
      x.value = String(u);
      y.value = String(v);
      paint();
    }
    pin.checked = true;
    pin.onchange = x.oninput = y.oninput = paint;
    get('mid').onclick = () => set(w / 2, t / 2);
    get('restorePivot').onclick = () => set(...h.center);
    get('ink').disabled = true;
    get('ink').onclick = () => {
      const temp = document.createElement('canvas'),
        s = Math.min(1, 1536 / Math.max(img.width, img.height));
      const W = (temp.width = Math.max(1, Math.round(img.width * s))),
        H = (temp.height = Math.max(1, Math.round(img.height * s)));
      const ctx = temp.getContext('2d')!;
      ctx.drawImage(img, 0, 0, W, H);
      const pixels = ctx.getImageData(0, 0, W, H).data;
      let l = W,
        r = -1,
        top = H,
        low = -1;
      for (let j = 0; j < H; j++) {
        for (let i = 0; i < W; i++) {
          if (pixels[(j * W + i) * 4 + 3] >= 32) {
            l = Math.min(i, l);
            r = Math.max(i, r);
            top = Math.min(j, top);
            low = Math.max(j, low);
          }
        }
      }
      if (r < 0) {
        message.textContent = 'No visible artwork.';
        return;
      }
      set(((l + r + 1) * w) / (2 * W), t - ((top + low + 1) * t) / (2 * H));
      message.textContent = 'Estimated from visible edges.';
    };
    function drag(e: PointerEvent) {
      const R = c.getBoundingClientRect();
      const clamp = (n: number, max: number) => Math.min(max, Math.max(0, Math.round(n * 100) / 100));
      set(
        clamp((((e.clientX - R.left) * 360) / R.width - a) / k, w),
        clamp(t - (((e.clientY - R.top) * 420) / R.height - b) / k, t),
      );
    }
    c.onpointerdown = (e) => {
      if (e.button === 0) {
        c.setPointerCapture(e.pointerId);
        drag(e);
      }
    };
    c.onpointermove = (e) => {
      if (c.hasPointerCapture(e.pointerId)) {
        drag(e);
      }
    };
    ok.onclick = () => {
      try {
        if (read() !== p) {
          throw Error('Design changed. Reopen Hull center.');
        }
        const hull = relocate(p, coords(), pin.checked);
        apply({ ...p, hull });
        box.close();
      } catch (e) {
        message.textContent = String(e);
      }
    };
    img.onload = () => {
      if (box.open && read() === p) {
        get('ink').disabled = false;
        paint();
      }
    };
    img.onerror = () => {
      message.textContent = 'Could not load preview.';
    };
    img.src = p.image;
    set(...h.center);
    box.onclose = () => {
      img.onload = img.onerror = null;
      box.remove();
    };
    box.showModal();
  };
}

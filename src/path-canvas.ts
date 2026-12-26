import type { Project } from './core';
import { pngReference } from './png-reference';
import { pathState, polarTarget } from './path-model';
import type { firingPlan, Obstacle } from './firing';
type Plan = ReturnType<typeof firingPlan>;
export function pathCanvas(
  canvas: HTMLCanvasElement,
  project: Project,
  move: (d: number, b: number) => void,
) {
  const ctx = canvas.getContext('2d')!,
    sprite = new Image(),
    hull = project.hull;
  let zoom = 1,
    panX = 0,
    panY = 0,
    scale = 1,
    span = 950,
    scheduled = 0;
  let drag: { id: number; pan: boolean; x: number; y: number } | undefined;
  let scene: { plan: Plan; radius: number; friend: Obstacle | null } | undefined;
  let live: SVGSVGElement | undefined;
  let originX = 0,
    originY = 0;
  function render() {
    scheduled = 0;
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) {
      return;
    }
    const ratio = Math.min(2, window.devicePixelRatio);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    if (!scene) {
      return;
    }
    const { plan, radius, friend } = scene;
    const matrix = live?.getScreenCTM();
    const rect = canvas.getBoundingClientRect();
    let cx = width / 2 + panX,
      cy = height * 0.76 + panY;
    scale = (zoom * Math.min(width * 0.63, height * 0.68)) / span;
    if (matrix) {
      scale = matrix.a;
      cx = matrix.e - rect.left + hull.center[0] * scale;
      cy = matrix.f - rect.top + (hull.height - hull.center[1]) * scale;
    }
    originX = cx;
    originY = cy;
    ctx.setTransform(ratio, 0, 0, ratio, ratio * cx, ratio * cy);
    if (!live) {
      ctx.strokeStyle = '#253143';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -Math.ceil(cx / 32) * 32; x < width - cx; x += 32) {
        if (x >= -cx) {
          ctx.moveTo(x, -cy);
          ctx.lineTo(x, height - cy);
        }
      }
      for (let y = -Math.ceil(cy / 32) * 32; y < height - cy; y += 32) {
        if (y >= -cy) {
          ctx.moveTo(-cx, y);
          ctx.lineTo(width - cx, y);
        }
      }
      ctx.stroke();
    }
    const tx = -plan.port * scale,
      ty = -plan.forward * scale;
    if (!live && sprite.naturalWidth) {
      ctx.drawImage(
        sprite,
        -hull.center[0] * scale,
        (hull.center[1] - hull.height) * scale,
        hull.width * scale,
        hull.height * scale,
      );
    }
    function circle(x: number, y: number, r: number, color: string) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.fillStyle = color + '28';
      ctx.fill();
      ctx.stroke();
    }
    ctx.lineWidth = 1.5;
    for (const row of plan.rows) {
      if (row.problem) {
        continue;
      }
      const x = -row.left * scale,
        y = -row.bow * scale;
      if (row.lead?.port !== undefined && row.lead.forward !== undefined) {
        const aimX = tx - row.lead.port * scale,
          aimY = ty - row.lead.forward * scale;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(aimX, aimY);
        ctx.setLineDash([6, 3]);
        ctx.strokeStyle = '#84caff';
        ctx.stroke();
        ctx.setLineDash([]);
        circle(aimX, aimY, 7, '#84caff');
        ctx.restore();
      }
      const { center, crosses } = pathState(row, plan, radius, friend);
      const color = center && !crosses ? '#72e8c1' : '#ffd084';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(
        x,
        y,
        scale * row.range,
        ((-90 - row.angle - row.arc / 2) * Math.PI) / 180,
        ((-90 - row.angle + row.arc / 2) * Math.PI) / 180,
      );
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.fillStyle = color + '18';
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash(center && !crosses ? [] : [6, 5]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      circle(x, y, 4, '#80cbff');
    }
    ctx.font = 'bold 12px system-ui';
    ctx.fillStyle = '#ffdc96';
    if (friend) {
      const x = -friend.port * scale,
        y = -friend.forward * scale;
      circle(x, y, friend.radius * scale, '#ffb879');
      ctx.fillStyle = '#ffd084';
      ctx.fillText('ALLY', x + friend.radius * scale + 8, y + 4);
    }
    if (tx + cx < 8 || ty + cy < 8 || tx + cx > width - 8 || ty + cy > height - 8) {
      ctx.fillStyle = '#ffdc96';
      ctx.fillText('Target off screen · Drag closer or return to plot', 14 - cx, 22 - cy);
      return;
    }
    circle(tx, ty, Math.max(7, radius * scale), '#f8fafc');
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('TARGET', tx - 24, ty - Math.max(7, radius * scale) - 10);
  }
  function refresh() {
    if (!scheduled) {
      scheduled = requestAnimationFrame(render);
    }
  }
  const resize = new ResizeObserver(refresh);
  resize.observe(canvas);
  sprite.onload = refresh;
  sprite.src = pngReference(project.image);
  function position(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    const pt = polarTarget(
      (originY - e.clientY + rect.top) / scale,
      (originX - e.clientX + rect.left) / scale,
    );
    move(pt.distance, pt.bearing);
  }
  canvas.onpointerdown = (e) => {
    if ((live && e.button === 1) || drag || e.button > 1) {
      return;
    }
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, pan: e.button === 1, x: e.clientX, y: e.clientY };
    if (!drag.pan) {
      position(e);
    }
  };
  canvas.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) {
      return;
    }
    if (drag.pan) {
      panX += e.clientX - drag.x;
      panY += e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      refresh();
    } else {
      position(e);
    }
  };
  canvas.onlostpointercapture =
    canvas.onpointercancel =
    canvas.onpointerup =
      (e) => {
        if (drag?.id === e.pointerId) {
          drag = undefined;
        }
      };
  canvas.onwheel = (e) => {
    if (live) {
      return;
    }
    e.preventDefault();
    zoom = Math.max(0.15, Math.min(15, zoom * Math.exp(-e.deltaY * 0.001)));
    refresh();
  };
  function fit() {
    if (!scene) {
      return;
    }
    const { plan, radius, friend } = scene;
    const width = canvas.clientWidth || 600,
      height = canvas.clientHeight || 500;
    let r = Math.max(
      hull.width,
      hull.height,
      100,
      Math.hypot(plan.port, plan.forward) + radius,
      friend ? Math.hypot(friend.port, friend.forward) + friend.radius : 0,
    );
    for (const row of plan.rows) {
      if (!row.problem) {
        r = Math.max(r, row.range + Math.hypot(row.left, row.bow));
      }
    }
    span = r;
    zoom = 0.66;
    panX = 0;
    panY = -height * 0.26;
    if (
      Math.abs(plan.port) + radius < r * 0.45 &&
      plan.forward > 0 &&
      !friend &&
      plan.rows.every((row) => !row.problem && Math.abs(row.angle) + row.arc / 2 < 35)
    ) {
      zoom = 1;
      panY = 0;
    }
    if (width < 250) {
      zoom *= 0.8;
    }
    refresh();
  }
  return {
    align(svg?: SVGSVGElement) {
      live = svg;
      refresh();
    },
    fit,
    draw(next: typeof scene, reset: boolean) {
      scene = next;
      if (reset) {
        fit();
      }
      refresh();
    },
    dispose() {
      resize.disconnect();
      sprite.onload = null;
      cancelAnimationFrame(scheduled);
      scene = undefined;
    },
  };
}

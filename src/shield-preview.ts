import { setCaption } from './canvas-frame.ts';
import { write } from './svg-patch';
import type { Project, Point } from './core';
import { effectiveShield, unfoldSeconds } from './effective-shield';
import { arcPath } from './defense';

type NodeFn = (tag: string, attrs: Record<string, unknown>) => SVGElement;
export function shieldPreview(box: HTMLElement, draw: () => void) {
  const panel = document.createElement('section');
  panel.id = 'shieldPreview';
  panel.innerHTML = `<label>Preview variant<select id="spVariant" aria-label="Preview variant"></select></label>
 <div class="spModes"><button id="spBase" type="button">Base</button><button type="button" id="spEffective" data-field="Shield preview">Effective</button></div>
 <div role="status" id="spResult"></div><div id="spStats"></div><div id="spMods"></div>
 <button type="button" id="spPlay" title="Illustrative timing. Replays shield opening without changing your project.">Quick deployment preview</button><label id="spClock"><input type="checkbox" id="spTiming"><span></span></label>`;
  box.querySelector('#shieldArc')!.parentElement!.after(panel);
  const by = (id: string) => panel.querySelector<HTMLElement>('#sp' + id)!;
  const select = by('Variant') as HTMLSelectElement,
    base = by('Base'),
    effective = by('Effective'),
    play = by('Play');
  const bearing = box.querySelector<HTMLInputElement>('#shieldBearing')!;
  let index = -1,
    view: boolean | undefined,
    signature = '',
    last = '',
    frame = 0;
  let replay: (() => void) | undefined;
  function reset() {
    view = undefined;
    index = -1;
    last = '';
    stop();
  }
  const clock = by('Timing') as HTMLInputElement;
  clock.onchange = draw;
  const caption = () => (clock.checked ? 'Preview deployment' : 'Quick deployment preview');
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    replay = undefined;
    setCaption(play, caption());
  }
  function choose(on: boolean) {
    view = on;
    draw();
  }
  select.onchange = () => {
    index = Number(select.value);
    choose(true);
  };
  base.onclick = () => choose(false);
  effective.onclick = () => choose(true);
  play.onclick = () => {
    if (frame) {
      draw();
      return;
    }
    replay?.();
  };
  function paint(p: Project, q: Point, r: number, node: NodeFn, active: boolean) {
    stop();
    const d = p.defense;
    if (!d) {
      return;
    }
    const v = p.variants;
    const key = JSON.stringify([v?.active, v?.entries.map((x) => x.name)]);
    if (key !== last) {
      last = key;
      index = v?.active ?? 0;
      view = undefined;
    }
    const out = effectiveShield(p, index)!;
    const showing = active && !out.error && (view ?? out.changed);
    const target = showing ? out : d;
    const real = unfoldSeconds(r, { ...target, speed: showing ? out.speed : 1 });
    by('Clock').querySelector('span')!.textContent = 'Real time · ' + real.toFixed(2) + ' s estimated';
    play.title = clock.checked ? 'Use estimated game timing' : 'Illustrative accelerated replay';
    const angle = target.type === 'OMNI' ? Number(bearing.value) : 0;
    if (active) {
      const labels = v?.entries.map((a, i) => a.name + (i === v.active ? ' · flight' : '')) ?? [];
      const next = JSON.stringify(labels);
      if (next !== signature) {
        signature = next;
        select.replaceChildren(...labels.map((n, i) => new Option(n, String(i))));
      }
      select.value = String(index);
      select.parentElement!.hidden = labels.length < 2;
      base.setAttribute('aria-pressed', String(!showing));
      effective.setAttribute('aria-pressed', String(showing));
      (effective as HTMLButtonElement).disabled = !!out.error;
      const result = by('Result');
      result.classList.toggle('bad', !!out.error);
      result.textContent = out.error
        ? 'Base only · ' + out.error
        : 'Base ' + d.arc + '°  →  ' + (out.type === 'OMNI' ? 'Omni' : 'Front') + ' ' + out.arc + '°';
      by('Stats').textContent = out.error
        ? ''
        : 'Damage taken ' + (showing ? out.damage : 100) + '%  ·  Unfold ×' + (showing ? out.speed : 1);
      by('Mods').textContent = out.error
        ? 'Review Hull modifications.'
        : showing
          ? out.effects.join('  /  ') || 'No shield modifiers'
          : 'Base view · modifiers excluded';
      box.querySelector<HTMLElement>('#bearingLabel')!.hidden =
        target.type !== 'OMNI' || target.arc === 360;
      box.querySelector('p')!.textContent = showing
        ? 'Cyan shows effective coverage. Dashed gold marks the base. Choose Base to drag the endpoints. Previewing a variant leaves the flight choice unchanged.'
        : 'Drag the amber endpoints to edit base coverage. Preview direction only affects the canvas.';
    }
    if (!(r > 0)) {
      return;
    }
    const path = (radius: number, arc: number, dir: number, attrs: Record<string, unknown>) =>
      node('path', {
        d: arcPath(q, radius, arc, dir),
        fill: 'none',
        'pointer-events': 'none',
        ...attrs,
      });
    if (showing) {
      path(r * 0.965, d.arc, d.type === 'OMNI' ? Number(bearing.value) : 0, {
        'data-base-arc': d.arc,
        stroke: '#ffcc7b',
        'stroke-width': 1.8,
        'stroke-dasharray': '5 3',
      });
    }
    const fill = path(r, target.arc, angle, {
      fill: '#68ddf7',
      'fill-opacity': showing ? 0.095 : 0,
      stroke: 'none',
    });
    const rim = path(r, target.arc, angle, {
      'data-shield-arc': target.arc,
      'data-preview': showing ? 'effective' : 'base',
      stroke: '#76e6ff',
      'stroke-width': 3,
    });
    function paintArc(n: number) {
      const segment = arcPath(q, r, n, angle);
      write(rim, 'd', segment);
      write(fill, 'd', n === 360 ? segment : segment + ' L ' + q.join(' ') + ' Z');
    }
    paintArc(target.arc);
    if (active) {
      replay = () => {
        const duration = clock.checked
          ? Math.max(1, real * 1000)
          : Math.max(
              300,
              (3600 * target.arc) / 360 / (showing ? out.speed : 1) / (target.type === 'FRONT' ? 2 : 1),
            );
        const start = performance.now();
        play.textContent = 'Stop preview';
        const tick = (time: number) => {
          if (!rim.isConnected) {
            stop();
            return;
          }
          const fraction = Math.min(1, Math.max(0.001, (time - start) / duration));
          paintArc(fraction * target.arc);
          if (fraction < 1) {
            frame = requestAnimationFrame(tick);
          } else {
            frame = 0;
            play.textContent = caption();
          }
        };
        frame = requestAnimationFrame(tick);
      };
    }
    return { showing, angle, target };
  }
  return { reset, stop, paint };
}

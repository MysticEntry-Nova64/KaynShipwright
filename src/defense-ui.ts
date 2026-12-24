import { setHidden } from './control-state.ts';
import { shieldPreview } from './shield-preview';
import { specials } from './systems';
import { setEmitter } from './defense';
import type { Project } from './core';
export function defensePanel(
  get: () => Project,
  change: (f: (p: Project) => void) => boolean,
  draw: () => void,
) {
  const box = document.createElement('section');
  box.id = 'defensePanel';
  box.innerHTML = `<label>Standalone defense<select data-field="Shield type" id="shieldType"><option value="">None · geometry only</option><option value="FRONT">Front</option><option value="OMNI">Omni</option></select></label>
 <div id="shieldDetails"><label>Base coverage °<input id="shieldArc" data-field="Shield coverage" type="number" min="1" max="360" step="1"></label>
 <label id="bearingLabel">Preview direction <output id="shieldDegrees">0°</output><input id="shieldBearing" aria-label="Preview direction in degrees" type="range" min="-180" max="180" value="0"></label>
 <button type="button" id="shieldFit">Fit radius to outline</button><details><summary>Shield performance</summary><div class="row"><label>Efficiency<input id="shieldEfficiency" type="number" min="0.01" max="10" step="any" title="Flux per point of absorbed damage"></label><label>Upkeep<input id="shieldUpkeep" type="number" min="0" max="10" step="any" title="Shield maintenance cost as a fraction of flux dissipation"></label></div></details></div><p class="hint"></p>`;
  document.getElementById('geometryFields')!.before(box);
  const input = (key: string) => box.querySelector<HTMLInputElement>('#shield' + key)!;
  const type = box.querySelector('select')!,
    bearing = input('Bearing');
  const preview = shieldPreview(box, draw);
  let doc: object | undefined;
  type.onchange = () => change((p) => setEmitter(p, type.value));
  bearing.oninput = () => {
    input('Degrees').textContent = bearing.value + '°';
    draw();
  };
  const fit = box.querySelector<HTMLButtonElement>('#shieldFit')!;
  fit.onclick = () =>
    change((p) => {
      const h = p.hull,
        [x, y] = h.shieldCenter;
      let r = 0;
      for (let i = 0; i < h.bounds.length; i += 2) {
        r = Math.max(r, Math.hypot(h.bounds[i] - x, h.bounds[i + 1] - y));
      }
      if (r > 0) {
        h.shieldRadius = Math.ceil(r * 10) / 10;
      }
    });
  const fields = { Arc: 'arc', Efficiency: 'efficiency', Upkeep: 'upkeep' } as const;
  for (const [id, key] of Object.entries(fields)) {
    const el = input(id);
    el.onchange = () => {
      const v = el.valueAsNumber;
      change((p) => {
        p.defense![key] = v;
      });
    };
  }
  return {
    preview,
    direction: () => Number(bearing.value),
    render(active: boolean, owner: object) {
      if (doc !== owner) {
        preview.reset();
        doc = owner;
        bearing.value = '0';
        input('Degrees').textContent = '0°';
      }
      setHidden(box, !active);
      if (!active || !get().defense) {
        preview.stop();
      }
      if (!active) {
        return;
      }
      fit.disabled = get().hull.bounds.length < 6;
      fit.title =
        'Enclose every outline vertex from the current shield center. Coverage angle stays unchanged.';
      const d = get().defense;
      const special = get().specialDefense;
      type.options[0].text = special ? specials[special.id] + ' · Systems' : 'None · geometry only';
      type.value = d?.type ?? '';
      box.querySelector<HTMLElement>('#shieldDetails')!.hidden = !d;
      box.querySelector<HTMLElement>('#bearingLabel')!.hidden = d?.type !== 'OMNI' || d.arc === 360;
      if (d) {
        for (const [id, key] of Object.entries(fields)) {
          input(id).value = String(d[key]);
        }
      }
      box.querySelector('p')!.textContent = special
        ? 'Edit this defense in Systems. Selecting a shield replaces it. The circle is geometry only.'
        : !d
          ? 'The dashed circle only sets radius. Choose a type to shield this hull in a standalone assembly.'
          : (d.type === 'FRONT'
              ? 'Fixed toward the bow.'
              : 'Rotates in game. Direction is preview only.') +
            ' Drag the amber endpoints to adjust coverage. Standalone export writes stats.';
    },
  };
}

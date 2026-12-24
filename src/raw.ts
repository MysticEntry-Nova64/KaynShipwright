import { renderPreview } from './preview-text';
import { removeWhenClosed } from './dialog-lifetime';
import { toShip, type Project } from './core';
import { systemFields } from './systems';
import { loadout } from './wings.ts';
import { openGameBrowser } from './game-browser';
export function showData(project: Project, edit?: () => void) {
  const d = document.createElement('dialog');
  document.querySelectorAll('dialog#rawPanel:not([open])').forEach((old) => old.remove());
  d.id = 'rawPanel';
  d.setAttribute('aria-labelledby', 'rawTitle');
  d.innerHTML = `<div class="comparisonHeader"><h2 id="rawTitle">ShipData</h2><button>Close</button></div>
 <button id="manageFits" hidden>Loadouts…</button> <button id="browseStock">Browse game data…</button><p></p><label>Section<select><option value="">Entire hull</option></select></label>
 <pre tabindex="0" aria-label="Read-only JSON"></pre><small>Select text and press Ctrl + C to copy. Changes belong in the editor.</small>`;
  d.querySelector<HTMLButtonElement>('#browseStock')!.onclick = () =>
    openGameBrowser(project.hull.hullId);
  if (edit) {
    const b = d.querySelector<HTMLButtonElement>('#manageFits')!;
    b.hidden = false;
    b.onclick = () => {
      d.close();
      edit();
    };
  }
  let hull = project.hull,
    caption = 'Export preview';
  try {
    hull = toShip(project);
  } catch {
    caption = 'Draft only · resolve errors before export';
  }
  d.querySelector('p')!.textContent = hull.hullName + ' · ' + caption + ' · Read only';
  const s = d.querySelector('select')!;
  for (const field of Object.keys(hull)) {
    s.add(new Option(field, field));
  }
  const pre = d.querySelector('pre')!;
  s.add(new Option('Docks · standalone ship', '@deck'));
  s.add(new Option('Systems & defenses · standalone ship', '@defense'));
  function update() {
    if (s.value === '@deck') {
      pre.textContent = JSON.stringify(
        {
          'fighter bays': loadout(project).capacity,
          builtInWings: loadout(project).fixed,
          variantWings: loadout(project).fitted,
          bays: hull.weaponSlots?.filter((slot) => slot.type === 'LAUNCH_BAY') ?? [],
        },
        null,
        2,
      );
      pre.scrollTop = 0;
      return;
    }
    if (s.value === '@defense') {
      const defense = project.defense;
      pre.textContent = JSON.stringify(
        {
          'shield type': defense?.type ?? 'NONE',
          'shield arc': defense?.arc ?? 0,
          'shield upkeep': defense?.upkeep ?? 0,
          'shield efficiency': defense?.efficiency ?? 0,
          ...systemFields(project),
        },
        null,
        2,
      );
      pre.scrollTop = 0;
      return;
    }
    renderPreview(pre, JSON.stringify(s.value ? { [s.value]: hull[s.value] } : hull, null, 2));
    pre.scrollTop = 0;
  }
  s.onchange = update;
  update();
  d.querySelector('button')!.onclick = () => d.close();
  removeWhenClosed(d);
  document.body.append(d);
  d.showModal();
}

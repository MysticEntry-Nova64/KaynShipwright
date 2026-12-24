import { shieldIssue } from './shield-mods';
import { attachmentIssue, geometrySummary, dishSummary, trialMounts } from './attachments';
import { flak } from './emitters';
import { inspectSystems } from './system-browser';
import { clone, type Project, validate } from './core';
import { systems, cloakHint, type SystemId } from './systems';
import { setEmitter } from './defense';
export function openSystems(
  read: () => Project,
  apply: (p: Project) => void,
  initial?: string,
  placeDish?: () => void,
) {
  const original = read(),
    d = document.createElement('dialog');
  d.id = 'systemsDialog';
  d.setAttribute('aria-labelledby', 'sysTitle');
  d.innerHTML = `<header><small></small><h2 id="sysTitle">Systems & defenses</h2></header>
 <label>Ship system<select id="sysMain"><option value="">None</option></select></label>
 <p id="sysHint"></p>
 <div id="lidarOptions" hidden>
 <button id="sysDish">Place dish & close…</button>
 <label>Standalone trial fitting<select id="trialFit"><option value="">None · dishes only</option></select></label>
 <p id="trialHint"></p></div>
 <label>Defense<select id="sysDefense"><option value="">None</option><option value="FRONT">Front shield</option><option value="OMNI">Omni shield</option><option value="phasecloak">Phase Cloak</option><option value="canister_flak">Canister Flak</option><option value="damper">Damper Field</option></select></label>
 <p id="sysHelp"></p>
 <div id="phaseStats"><label>Activation · % max flux<input type="number" step="any" min="0" max="100" id="sysCost"></label>
 <label>Upkeep · % flux/sec<input type="number" step="any" min="0" max="100" id="sysRate"></label></div>
 <label id="sysReview" hidden><input type="checkbox"  id="sysConsent"><span></span></label>
 <div id="sysInfo" role="status"></div>
 <footer><button id="sysBrowse" style="margin-right:auto">Browse systems…</button><button id="sysCancel">Cancel</button><button id="sysApply" class="primary">Apply</button></footer>`;
  document.body.append(d);
  const main = d.querySelector<HTMLSelectElement>('#sysMain')!,
    def = d.querySelector<HTMLSelectElement>('#sysDefense')!;
  const cost = d.querySelector<HTMLInputElement>('#sysCost')!,
    rate = d.querySelector<HTMLInputElement>('#sysRate')!;
  const ok = d.querySelector<HTMLButtonElement>('#sysApply')!,
    note = d.querySelector<HTMLElement>('#sysInfo')!;
  d.querySelector('small')!.textContent = original.hull.hullName + ' · Standalone base hull';
  for (const [id, [name]] of Object.entries(systems)) {
    main.add(new Option(name, id));
  }
  main.value = original.systemId ?? '';
  const review = d.querySelector<HTMLElement>('#sysReview')!,
    consent = d.querySelector<HTMLInputElement>('#sysConsent')!;
  review.hidden = !original.unmappedSystems?.length;
  if (!review.hidden) {
    review.querySelector('span')!.textContent =
      'Leave these unsupported systems out of this copy — ' + original.unmappedSystems!.join(', ');
  }
  const sp = original.specialDefense;
  def.value = sp?.id ?? original.defense?.type ?? '';
  cost.value = String(sp?.id === 'phasecloak' ? Number((100 * sp.cost).toFixed(8)) : 5);
  rate.value = String(sp?.id === 'phasecloak' ? Number((100 * sp.upkeep).toFixed(8)) : 5);
  const fit = d.querySelector<HTMLSelectElement>('#trialFit')!;
  for (const slot of trialMounts(original)) {
    fit.add(new Option(slot.id + ' · Light Autocannon', slot.id));
  }
  if (original.lidarTrialId) {
    if (!trialMounts(original).some((s) => s.id === original.lidarTrialId)) {
      fit.add(new Option('Unavailable · ' + original.lidarTrialId, original.lidarTrialId));
    }
    fit.value = original.lidarTrialId;
  }
  d.querySelector<HTMLButtonElement>('#sysDish')!.onclick = () => {
    d.close();
    placeDish?.();
  };
  function draft() {
    const p = clone(original);
    if (!p.variants && main.value === 'lidararray' && fit.value) {
      p.lidarTrialId = fit.value;
    } else {
      delete p.lidarTrialId;
    }
    if (consent.checked) {
      delete p.unmappedSystems;
    }
    if (main.value) {
      p.systemId = main.value as SystemId;
    } else {
      delete p.systemId;
    }
    if (def.value === (sp?.id ?? original.defense?.type ?? '') && def.value !== 'phasecloak') {
      return p;
    }
    delete p.specialDefense;
    if (def.value === 'FRONT' || def.value === 'OMNI') {
      setEmitter(p, def.value);
    } else {
      delete p.defense;
      if (def.value === 'damper' || def.value === flak) {
        p.specialDefense = { id: def.value };
      }
      if (def.value === 'phasecloak') {
        p.specialDefense = {
          id: 'phasecloak',
          cost: cost.valueAsNumber / 100,
          upkeep: rate.valueAsNumber / 100,
        };
      }
    }
    return p;
  }
  function update() {
    const lidar = main.value === 'lidararray';
    d.querySelector<HTMLElement>('#lidarOptions')!.hidden = !lidar;
    d.querySelector('#trialHint')!.textContent = fit.value
      ? 'Only the trial variant uses this fitting. Place dish closes without applying changes.'
      : 'For a functional trial, select an empty small ballistic hardpoint. Place dish closes without applying changes.';
    const cloak = def.value === 'phasecloak',
      damper = def.value === 'damper';
    d.querySelector<HTMLElement>('#phaseStats')!.hidden = !cloak;
    d.querySelector('#sysHint')!.textContent = main.value
      ? systems[main.value as SystemId][1]
      : 'Choose a ship ability independently of the defense.';
    d.querySelector('#sysHelp')!.textContent = cloak
      ? cloakHint
      : def.value === flak
        ? 'Uses the defense slot and the hull’s system emitters. Replaces a conventional shield.'
        : damper
          ? 'Temporarily reduces incoming damage. The ship stays visible and can still collide.'
          : def.value
            ? 'Adjust coverage, efficiency and upkeep in the Shield inspector.'
            : 'No active defense. The shield radius remains available for editing.';
    if (original.variants) {
      fit.closest('label')!.hidden = true;
      d.querySelector('#trialHint')!.textContent =
        'Fittings are managed in ShipData → Loadouts. Place dish closes without applying changes.';
    }
    const error =
      !review.hidden && !consent.checked
        ? 'Inspect these IDs in Browse systems. Confirm omission or cancel to keep the project unchanged.'
        : cloak && [cost, rate].some((i) => !i.value || !i.validity.valid)
          ? 'Enter both percentages from 0 to 100.'
          : attachmentIssue(draft()) || validate(draft()).errors[0];
    const stale = shieldIssue(draft(), original.variants);
    note.classList.toggle('modProblem', !!stale);
    note.textContent =
      error ||
      (stale ? 'Review Loadouts before assembly export · ' + stale : '') ||
      (lidar ? dishSummary(original) + ' · Base hull' : '') ||
      (def.value === flak || main.value === flak
        ? geometrySummary(original) +
          ' · Standalone base hull. ' +
          (original.defense && def.value === flak
            ? 'Replaces the current shield.'
            : 'Use the canvas to edit these points.')
        : original.defense && (cloak || damper)
          ? 'Applying replaces the shield settings. The radius and center are preserved.'
          : 'Changes apply to this project. Review any differences in Ship assembly.');
    ok.disabled = !!error;
  }
  function browse(id: string) {
    inspectSystems(id, (r) => {
      const field = r.slot === 'Defense' ? def : main;
      field.value = r.id;
      update();
      field.focus();
    });
  }
  d.querySelector<HTMLButtonElement>('#sysBrowse')!.onclick = () =>
    browse(
      original.unmappedSystems?.[0] ??
        (def.value === 'phasecloak' ? 'phasecloak' : main.value || def.value),
    );
  d.oninput = update;
  d.onchange = update;
  ok.onclick = () => {
    if (read() !== original) {
      note.textContent = 'The design changed. Reopen Systems.';
      return;
    }
    const p = draft();
    if (attachmentIssue(p) || validate(p).errors.length) {
      return;
    }
    d.close();
    if (JSON.stringify(p) !== JSON.stringify(original)) {
      apply(p);
    }
  };
  d.querySelector<HTMLButtonElement>('#sysCancel')!.onclick = () => d.close();
  d.onclose = () => d.remove();
  update();
  d.showModal();
  main.focus();
  if (initial !== undefined) {
    browse(initial);
  }
}

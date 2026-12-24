import { pickCampaign } from './campaign-library';
import { operational } from './campaign';
import type { Project } from './core';
import {
  classes,
  names,
  templates,
  values,
  profile,
  invalid,
  statsError,
  limitFor,
  type Size,
  type Key,
} from './statistics';
import { initial, issue, reviewFits } from './loadouts';
import { compareVariants } from './variant-compare';
const sections: Record<string, [Key, string, string][]> = {
  Hull: [
    ['hitpoints', 'Hull integrity', 'Damage the hull can absorb'],
    ['armor rating', 'Armor', 'Base armor before modifications'],
    ['mass', 'Mass', 'Affects inertia in collisions'],
    ['ordnance points', 'Ordnance points', 'Shared spending limit for each variant'],
    ['max flux', 'Flux capacity', 'Flux before overload'],
    ['flux dissipation', 'Dissipation /s', 'Base flux cleared per second'],
    ['shield efficiency', 'Shield efficiency', 'Flux per damage point · lower is better'],
    ['shield upkeep', 'Shield upkeep', 'Fraction of base dissipation while raised'],
  ],
  Motion: [
    ['max speed', 'Speed', 'Units per second without boosts'],
    ['acceleration', 'Acceleration', 'Speed gained per second'],
    ['deceleration', 'Deceleration', 'Speed lost per second'],
    ['max turn rate', 'Turn rate °/s', 'Maximum rotation without boosts'],
    ['turn acceleration', 'Turn acceleration °/s²', 'How quickly the ship reaches full turn rate'],
  ],
  Operations: [
    ['fleet pts', 'Fleet points', 'Fleet composition value'],
    ['supplies/rec', 'Recovery supplies', 'Base deployment cost in supplies'],
    ['supplies/mo', 'Monthly supplies', 'Base maintenance per month'],
    ['cr %/day', 'Readiness per day %', 'Base combat readiness recovered daily'],
    ['CR to deploy', 'Deployment CR %', 'Readiness spent per deployment'],
    ['peak CR sec', 'Peak time · s', 'Seconds before readiness starts declining'],
    ['CR loss/sec', 'CR loss %/s', 'Readiness lost after peak time'],
  ],
  Logistics: [
    ['min crew', 'Minimum crew', 'Crew needed to operate'],
    ['max crew', 'Crew capacity', 'Maximum crew carried'],
    ['cargo', 'Cargo space', 'Storage capacity'],
    ['fuel', 'Fuel capacity', 'Maximum fuel carried'],
    ['fuel/ly', 'Fuel per light-year', 'Base hyperspace travel cost'],
    ['max burn', 'Maximum burn', 'Campaign travel speed'],
    ['base value', 'Base value', 'Credits before market adjustments'],
  ],
};
export function editStatistics(p: Project, apply: (candidate: Project) => void, requested?: Size) {
  const d = document.createElement('dialog');
  d.id = 'shipStats';
  d.setAttribute('aria-labelledby', 'ssTitle');
  d.innerHTML = `<small>SHIPDATA &nbsp; / &nbsp; STANDALONE EXPORT</small><h2 id="ssTitle">Ship statistics</h2>
 <div class="ssTop"><label>Hull class<select id="ssClass"></select></label><label>Reference template<select id="ssRef"></select></label><button id="ssRestore">Use template</button></div>
 <p id="ssInfo"></p><nav aria-label="Statistics sections"></nav><section></section>
 <details><summary></summary><div id="ssReview"></div></details><div role="status"></div>
 <footer><button id="ssCompare">Compare…</button><button id="ssImport">Copy game values…</button><button id="ssCancel">Cancel</button><button id="ssApply">Apply changes</button></footer>`;
  document.body.append(d);
  const size = d.querySelector<HTMLSelectElement>('#ssClass')!,
    ref = d.querySelector<HTMLSelectElement>('#ssRef')!;
  const btn = (id: string) => d.querySelector<HTMLButtonElement>('#ss' + id)!;
  const form = d.querySelector('section')!,
    nav = d.querySelector('nav')!,
    status = d.querySelector<HTMLElement>('[role=status]')!;
  const draft = structuredClone(p),
    v = (draft.variants = initial(p)),
    base = values(p);
  if (v.budget === undefined) {
    base['ordnance points'] = Math.max(...v.entries.map((a) => reviewFits(p, a).op));
  }
  const data = { ...base },
    fields = new Map<Key, HTMLInputElement>();
  classes.forEach((s, i) => {
    size.add(new Option(names[i], s));
    ref.add(new Option(templates[s].name + ' · ' + names[i], s));
  });
  size.value = ref.value =
    requested ?? (classes.includes(p.hull.hullSize as Size) ? p.hull.hullSize : 'CRUISER');
  let auto = v.budget === undefined;
  const oldClass = p.statistics ? p.hull.hullSize : 'CRUISER';
  const origin = p.statistics ? '' : 'Legacy export uses cruiser values. ';
  d.querySelector('#ssInfo')!.textContent =
    origin +
    'Changing class keeps your values. Templates replace stats and class, preserving shield geometry.';
  function refresh() {
    draft.hull.hullSize = size.value;
    draft.statistics = profile(data);
    if (auto) {
      delete v.budget;
    } else {
      v.budget = data['ordnance points'];
    }
    if (draft.defense) {
      draft.defense.efficiency = data['shield efficiency'];
      draft.defense.upkeep = data['shield upkeep'];
    }
    const changes = [] as string[];
    if (oldClass !== size.value) {
      changes.push('Export class · ' + oldClass + ' → ' + size.value);
    }
    if (!auto && p.variants?.budget === undefined) {
      changes.push('Auto OP → fixed limit');
    }
    let error = '';
    for (const [k, input] of fields) {
      const bad = invalid(k, data[k]);
      if (bad && !error) {
        error = input.dataset.group + ' · ' + bad;
      }
      input.setAttribute('aria-invalid', String(!!bad));
      if (k === 'ordnance points' && auto) {
        data[k] = Math.max(...v.entries.map((a) => reviewFits(draft, a).op));
        input.value = String(data[k]);
        input.nextElementSibling!.textContent = 'Auto from loadouts · edit to set a fixed limit';
      } else if (k === 'ordnance points') {
        input.nextElementSibling!.textContent = 'Shared spending limit for each variant';
      }
      const changed = data[k] !== base[k];
      input.closest('label')!.classList.toggle('changed', changed);
      if (changed) {
        changes.push(k + ' · ' + base[k] + ' → ' + data[k]);
      }
    }
    error =
      error ||
      statsError(draft) ||
      (issue(draft, v) ? issue(draft, v) + ' Review Loadouts before switching.' : '');
    d.querySelector('summary')!.textContent = changes.length + ' changes · Review before applying';
    d.querySelector('#ssReview')!.textContent = changes.join('\n') || 'Current numbers retained.';
    status.textContent =
      error ||
      'Up to ' +
        limitFor(draft) +
        ' vents and capacitors each · ' +
        (p.defense ? 'Shield enabled' : 'Shield settings available in Shield');
    status.classList.toggle('bad', !!error);
    btn('Compare').disabled = !!error;
    btn('Apply').disabled = !!error || (!!p.statistics && !changes.length);
  }
  function select(group: string) {
    for (const child of nav.children) {
      child.setAttribute('aria-pressed', String(child.textContent === group));
    }
    for (const input of fields.values()) {
      input.closest('label')!.hidden = input.dataset.group !== group;
    }
  }
  for (const [group, list] of Object.entries(sections)) {
    const tab = document.createElement('button');
    tab.textContent = group;
    tab.onclick = () => select(group);
    nav.append(tab);
    for (const [k, label, help] of list) {
      if (k.startsWith('shield ') && !p.defense) {
        continue;
      }
      const box = document.createElement('label'),
        input = document.createElement('input'),
        note = document.createElement('span');
      input.type = 'number';
      input.step = 'any';
      input.dataset.group = group;
      input.dataset.stat = k;
      input.value = String(data[k]);
      input.setAttribute('aria-label', label);
      note.id = 'ssHint' + fields.size;
      input.setAttribute('aria-describedby', note.id);
      note.textContent = help;
      box.append(label, input, note);
      form.append(box);
      fields.set(k, input);
      input.oninput = () => {
        if (k === 'ordnance points') {
          auto = false;
        }
        data[k] = input.valueAsNumber;
        refresh();
      };
    }
  }
  ref.onchange = () => {
    btn('Restore').textContent = 'Use template';
  };
  size.onchange = refresh;
  btn('Restore').onclick = () => {
    d.querySelector('#ssInfo')!.textContent = 'Template applied to draft. Review before applying.';
    auto = false;
    size.value = ref.value;
    for (const [k, input] of fields) {
      data[k] = templates[ref.value as Size].values[k];
      input.value = String(data[k]);
    }
    btn('Restore').textContent = 'Restore template';
    refresh();
  };
  btn('Import').onclick = () =>
    pickCampaign((name, b) => {
      for (const k of operational) {
        data[k] = b[k];
        fields.get(k)!.value = String(b[k]);
      }
      select('Logistics');
      refresh();
      d.querySelector('#ssInfo')!.textContent =
        'Copied Operations and Logistics from ' + name + '. Review before applying.';
      d.querySelector('details')!.open = true;
    }, true);
  btn('Compare').onclick = () => compareVariants(draft, v, true);
  btn('Apply').onclick = () => {
    refresh();
    if (!btn('Apply').disabled) {
      d.close();
      apply(draft);
    }
  };
  btn('Cancel').onclick = () => d.close();
  d.onclose = () => d.remove();
  select('Hull');
  refresh();
  d.showModal();
  size.focus();
}

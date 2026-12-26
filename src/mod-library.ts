const inspectionNotes = new Map([
  [
    'safetyoverrides',
    'RC10 Hammerhead trial · Heavy Needler range fell from 700 to 512.5. Venting disabled. Hull restrictions and combined effects need verification.',
  ],
  [
    'converted_hangar',
    'Added one bay in the RC10 Hammerhead fixture. Wing selection, crew and carrier restrictions still need validation.',
  ],
  [
    'missile_autoloader',
    'Limited reload pool for eligible launchers. A successful spawn does not verify reload timing or exhaustion.',
  ],
  [
    'fragment_swarm',
    'Requires separate verification of swarm behavior, compatible weapons and visual effects.',
  ],
]);
import { targetingConflict } from './fitted-effects';
import { costFor } from './statistics';
import { stockMods } from './stock-mods';
import { explanation } from './hullmods';
import { shieldReason } from './shield-mods';
import { reviewFits, type Variants, type Preset } from './loadouts';
import type { Project } from './core';
export function library(p: Project, v: Variants, a: Preset, fit: (id: string) => void) {
  const d = document.createElement('dialog');
  d.id = 'modLibrary';
  d.setAttribute('aria-labelledby', 'mlTitle');
  d.innerHTML = `<small></small><h2 id="mlTitle">Hull modifications</h2>
 <div class="mlBar"><input id="modQuery" type="search" aria-label="Search modifications" placeholder="Search by name, category or ID"><select id="mlFilter" aria-label="Show modifications"><option value="">All stock</option><option value="ready">Compatible</option><option value="blocked">Incompatible</option><option value="inspect">Inspect only</option></select></div>
 <div id="mlCount" role="status"></div><div id="mlList" tabindex="0" role="region" aria-label="Matching modifications"></div>
 <footer><span>Installation choices depend on the modification. One shield S-mod per variant.</span><button>Back</button></footer>`;
  document.body.append(d);
  const input = d.querySelector('input')!,
    filter = d.querySelector('select')!,
    list = d.querySelector<HTMLElement>('#mlList')!;
  const left = v.budget === undefined ? undefined : v.budget - reviewFits(p, a).op;
  d.querySelector('small')!.textContent = [
    a.name,
    p.defense
      ? p.defense.type + ' · ' + p.defense.arc + '°'
      : p.specialDefense?.id === 'phasecloak'
        ? 'Phase Cloak'
        : 'No shield',
    left === undefined ? 'Auto budget' : left + ' OP left',
  ].join('   /   ');
  const choices = stockMods
    .map((raw) => {
      const m = { ...raw, op: costFor(p, raw.id) ?? null };
      const installed = [v.builtIns, a.hullMods, a.permaMods, a.sMods].some((xs) => xs?.includes(m.id));
      const effect = explanation(m.id),
        reason =
          targetingConflict(p.hull, m.id, [
            ...(a.hullMods ?? []),
            ...(v.builtIns ?? []),
            ...(a.permaMods ?? []),
          ]) || shieldReason(p, m.id, [...(a.hullMods ?? []), ...(a.sMods ?? [])]);
      const state = installed ? 'installed' : !effect ? 'inspect' : reason ? 'blocked' : 'ready';
      return { m, effect, reason, state };
    })
    .sort(
      (firstMod, secondMod) =>
        ['ready', 'installed', 'blocked', 'inspect'].indexOf(firstMod.state) -
        ['ready', 'installed', 'blocked', 'inspect'].indexOf(secondMod.state),
    );
  function draw() {
    list.replaceChildren();
    list.scrollTop = 0;
    const q = input.value.toLowerCase().trim().split(/\s+/);
    for (const { m, effect, reason, state } of choices) {
      if (filter.value && state !== filter.value) {
        continue;
      }
      const text = [m.name, m.category, m.id].join(' ').toLowerCase();
      if (!q.every((t) => text.includes(t))) {
        continue;
      }
      const row = document.createElement('div'),
        desc = document.createElement('div'),
        name = document.createElement('strong'),
        hint = document.createElement('p');
      name.textContent = m.name + (m.op === null ? '' : '  ·  ' + m.op + ' OP');
      hint.textContent =
        reason ||
        (p.defense?.arc === 360 && m.id === 'extendedshieldemitter'
          ? 'Already at 360°. Check for wasted coverage.'
          : effect) ||
        inspectionNotes.get(m.id) ||
        m.id + '  ·  ' + m.script;
      if (state === 'blocked') {
        hint.className = 'modProblem';
      }
      desc.append(name, hint);
      row.append(desc);
      if (state === 'ready') {
        const b = document.createElement('button');
        b.textContent = 'Fit';
        b.dataset.mod = m.id;
        b.setAttribute('aria-label', 'Fit ' + m.name);
        if (left !== undefined && m.op! > left) {
          const warn = document.createElement('p');
          warn.className = 'modProblem';
          warn.textContent = 'Over budget by ' + (m.op! - left) + ' OP. Adjust before applying.';
          desc.append(warn);
        }
        b.onclick = () => {
          d.close();
          fit(m.id);
        };
        row.append(b);
      } else {
        const label = document.createElement('span');
        label.textContent =
          state === 'installed' ? 'Installed' : state === 'blocked' ? 'Unavailable' : 'Inspect only';
        row.append(label);
      }
      list.append(row);
    }
    d.querySelector('#mlCount')!.textContent = list.children.length
      ? list.children.length + ' of ' + stockMods.length + ' stock modifications'
      : 'No matches. Change the search or filter.';
  }
  input.oninput = filter.onchange = draw;
  d.querySelector<HTMLButtonElement>('footer button')!.onclick = () => d.close();
  d.onclose = () => d.remove();
  draw();
  d.showModal();
  input.focus();
}

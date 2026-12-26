import { costFor } from './statistics';
import type { Project } from './core';
import type { Variants, Preset } from './loadouts';
import { supportedMods, explanation, modCost } from './hullmods';
import { shieldMods, shieldReason } from './shield-mods';
import { library } from './mod-library';
import { fittedEffects } from './fitted-effects';
export function drawMods(box: HTMLElement, p: Project, v: Variants, a: Preset, status: () => void) {
  box.innerHTML = '<div class="modRows"></div><button id="modAdd">Add modification…</button>';
  const summary = box.parentElement!.querySelector('summary')!,
    add = box.querySelector('button')!,
    rows = box.querySelector<HTMLElement>('.modRows')!;
  function refresh() {
    rows.replaceChildren();
    const installed = supportedMods.filter((m) =>
      [a.hullMods, a.permaMods, v.builtIns, a.sMods].some((xs) => xs?.includes(m.id)),
    );
    summary.textContent =
      'Hull modifications   ·   ' + installed.length + ' installed   /   ' + modCost(a, p) + ' OP';
    for (const m of installed) {
      const row = document.createElement('label'),
        desc = document.createElement('span'),
        hint = document.createElement('small'),
        s = document.createElement('select');
      desc.textContent = m.name;
      const other = v.entries.find(
        (x) => x !== a && (x.hullMods?.includes(m.id) || x.permaMods?.includes(m.id)),
      );
      const bad = shieldReason(p, m.id, [...(a.hullMods ?? []), ...(a.sMods ?? [])]);
      hint.textContent = bad || explanation(m.id)!;
      if (bad) {
        hint.className = 'modProblem';
      }
      if (other && !shieldMods.has(m.id) && !fittedEffects.has(m.id)) {
        hint.textContent += ' Remove from ' + other.name + ' before sharing.';
      }
      desc.append(hint);
      row.append(desc, s);
      rows.append(row);
      s.id = 'mod-' + m.id;
      s.setAttribute('aria-label', m.name);
      s.add(new Option('Fitted · ' + costFor(p, m.id) + ' OP', 'fit'));
      if (shieldMods.has(m.id)) {
        const o = new Option('S-mod · 0 OP', 'sm');
        o.disabled = !!a.sMods?.length && !a.sMods.includes(m.id);
        s.add(o);
        if (o.disabled) {
          o.textContent = 'S-mod slot in use';
        }
        if (p.defense?.arc === 360 && m.id === 'extendedshieldemitter') {
          hint.textContent = 'Already at 360°. Check for wasted coverage.';
          hint.className = 'modProblem';
        }
      } else if (!fittedEffects.has(m.id)) {
        s.add(new Option('Permanent · 0 OP', 'perm'));
        const shared = new Option('Built-in · all variants', 'all');
        shared.disabled = !!other;
        s.add(shared);
      }
      s.add(new Option(v.builtIns?.includes(m.id) ? 'Remove from all' : 'Remove', 'off'));
      s.value = a.sMods?.includes(m.id)
        ? 'sm'
        : v.builtIns?.includes(m.id)
          ? 'all'
          : a.permaMods?.includes(m.id)
            ? 'perm'
            : 'fit';
      s.onchange = () => {
        const without = (ids: string[] = []) => ids.filter((id) => id !== m.id);
        a.sMods = without(a.sMods);
        v.builtIns = without(v.builtIns);
        a.hullMods = without(a.hullMods);
        a.permaMods = without(a.permaMods);
        if (s.value === 'sm') {
          a.sMods.push(m.id);
        }
        if (s.value === 'all') {
          v.builtIns.push(m.id);
        }
        if (s.value === 'perm') {
          a.permaMods.push(m.id);
        }
        if (s.value === 'fit') {
          a.hullMods.push(m.id);
        }
        refresh();
        (document.getElementById(s.id) ?? add).focus();
      };
    }
    status();
  }
  add.onclick = () =>
    library(p, v, a, (id) => {
      (a.hullMods ??= []).push(id);
      refresh();
      document.getElementById('mod-' + id)?.focus();
    });
  refresh();
}

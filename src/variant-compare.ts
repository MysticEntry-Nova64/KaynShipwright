import { templates, classes, rank, names as classNames } from './statistics';
import { performanceRows } from './performance';
import type { Project } from './core';
import { names } from './hullmods';
import { equipment } from './equipment';
import { wingLabel, loadout } from './wings';
import { reviewFits, fittedWings, type Preset, type Variants, issue } from './loadouts';
export function comparison(p: Project, a: Preset, b: Preset) {
  const values = (v: Preset) => {
    const r = reviewFits(p, v);
    return [
      String(r.op),
      names(v.hullMods),
      names(v.permaMods),
      names(v.sMods),
      String(v.vents),
      String(v.capacitors),
      fittedWings(p, v).map(wingLabel).join(', ') || 'None',
      ...[...new Set([...a.fits, ...b.fits].map((f) => f.slot))].map((id) => {
        const f = v.fits.find((x) => x.slot === id);
        return f ? (equipment[f.item]?.name ?? f.item) + ' · G' + (f.group + 1) : 'Empty';
      }),
      ...v.groups.map((g, i) =>
        v.fits.some((f) => f.group === i)
          ? (g.mode === 'LINKED' ? 'Linked' : 'Alternating') + (g.auto ? ' · Auto' : '')
          : 'Unused',
      ),
      ...(p.systemId === 'lidararray' ? [String(r.eligible)] : []),
    ];
  };
  const x = values(a),
    y = values(b);
  return [
    'OP used',
    'Fitted mods',
    'Permanent mods',
    'S-mod',
    'Flux vents',
    'Capacitors',
    'Fitted wings',
    ...new Set([...a.fits, ...b.fits].map((f) => f.slot)),
    'Group 1',
    'Group 2',
    'Group 3',
    ...(p.systemId === 'lidararray' ? ['Lidar eligible'] : []),
  ].map((label, i) => [label, x[i], y[i]]);
}
import { attachCampaign } from './campaign-ui';
export function compareVariants(
  p: Project,
  v: Variants,
  direct = false,
  startInCampaign = false,
  openShips: Project[] = [],
  hold?: import('./section-cargo').StoragePreview,
) {
  const d = document.createElement('dialog');
  d.id = 'compareVariants';
  d.setAttribute('aria-labelledby', 'cvTitle');
  d.innerHTML = `<div class="cvBar"><div><small>SHIPDATA</small><h2 id="cvTitle"></h2></div><div><button id="cvStats">Performance</button> <button id="cvCampaign">Campaign</button> <button id="cvFits">Loadouts</button></div></div>
 <div id="cvScope"></div><div class="cvScroll"><table><thead><tr><th>Property</th><th><select aria-label="Left variant"></select></th><th><select aria-label="Right variant"></select></th></tr></thead><tbody></tbody></table>
 <details id="cvWhy"><summary>What changes these values?</summary><div></div></details></div>
 <footer><span role="status"></span><button></button></footer>`;
  document.body.append(d);
  const [left, right] = d.querySelectorAll('select');
  const stats = d.querySelector<HTMLButtonElement>('#cvStats')!,
    fits = d.querySelector<HTMLButtonElement>('#cvFits')!,
    why = d.querySelector<HTMLDetailsElement>('#cvWhy')!,
    scope = d.querySelector<HTMLElement>('#cvScope')!;
  const close = d.querySelector<HTMLButtonElement>('footer button')!;
  const ops = attachCampaign(d, p, v, openShips, hold),
    campaignButton = d.querySelector<HTMLButtonElement>('#cvCampaign')!;
  let campaign = startInCampaign;
  let mode = direct || v.entries.length === 1;
  const others = () => (v.entries.length > 1 ? (v.active + 1) % v.entries.length : v.active);
  const choices = { stats: [-1, v.active], fits: [v.active, others()] };
  function draw() {
    const [i, j] = [+left.value, +right.value];
    choices[mode ? 'stats' : 'fits'] = [i, j];
    const report = mode ? performanceRows(p, v, i, j) : undefined;
    const rows = report?.rows ?? comparison(p, v.entries[i], v.entries[j]);
    const body = d.querySelector('tbody')!;
    body.replaceChildren();
    for (const [label, x, y] of rows) {
      const tr = body.insertRow();
      tr.classList.toggle('different', x !== y);
      const h = document.createElement('th');
      h.scope = 'row';
      h.textContent = label;
      tr.append(h);
      for (const text of [x, y]) {
        tr.insertCell().textContent = text;
      }
    }
    const problem = issue(p, v) || report?.values.find((x) => x.warning)?.warning;
    const status = d.querySelector<HTMLElement>('footer span')!;
    status.classList.toggle('bad', !!problem);
    status.textContent =
      problem ||
      rows.filter((r) => r[1] !== r[2]).length +
        ' differences · Flight variant stays ' +
        v.entries[v.active].name +
        ' · ' +
        (v.budget === undefined ? 'Auto budget' : v.budget + ' OP budget') +
        (!mode && v.builtIns?.length ? ' · Shared hull: ' + names(v.builtIns) : '') +
        (!mode && loadout(p).fixed.length ? ' · Built-ins shared' : '');
    if (report) {
      const notes = why.querySelector('div')!;
      notes.replaceChildren();
      for (const [k, index] of [i, j].entries()) {
        const s = report.values[k],
          a = v.entries[index],
          line = document.createElement('p');
        line.textContent = a
          ? a.name +
            ' · ' +
            a.vents +
            ' vents, ' +
            a.capacitors +
            ' capacitors · Mods: ' +
            s.mods +
            ' · S-mod: ' +
            s.enhanced
          : index === -1
            ? 'Base hull · Project defense without upgrades.'
            : templates[classes[-index - 2]].name + ' · Stock base without loadout.';
        notes.append(line);
      }
      for (const text of [
        'Each vent adds 10 dissipation per second. Each capacitor adds 200 capacity. Reinforced Bulkheads adds 40% hull. Heavy Armor scales with class.',
        'Auxiliary Thrusters adds 50% to normal turning and braking and doubles acceleration. Zero flux can add 10°/s. Shield damage is the fraction taken before efficiency. Deployment is estimated from radius, arc, type and unfold multiplier.',
      ]) {
        const line = document.createElement('p');
        line.textContent = text;
        notes.append(line);
      }
    }
  }
  function render() {
    campaignButton.setAttribute('aria-pressed', String(campaign));
    ops.top.hidden = !campaign;
    scope.hidden = false;
    d.querySelector('.cvScroll')!.scrollTop = 0;
    why.open = false;
    if (campaign) {
      stats.setAttribute('aria-pressed', 'false');
      fits.setAttribute('aria-pressed', 'false');
      d.classList.add('cvStats');
      ops.render();
      return;
    }
    why.querySelector('summary')!.textContent = 'What changes these values?';
    d.classList.toggle('cvStats', mode);
    stats.setAttribute('aria-pressed', String(mode));
    fits.setAttribute('aria-pressed', String(!mode));
    d.querySelector('h2')!.textContent = mode ? 'Ship performance' : 'Compare variants';
    d.querySelector('small')!.textContent = 'SHIPDATA  /  ' + p.hull.hullName;
    scope.hidden = why.hidden = !mode;
    scope.textContent =
      (p.statistics ? classNames[rank(p)] : 'Legacy survey cruiser') +
      ' · Estimates exclude skills, temporary effects and external mods.';
    for (const [k, s] of [left, right].entries()) {
      s.replaceChildren();
      if (mode) {
        s.add(new Option(p.statistics ? 'Base hull' : 'Base cruiser', '-1'));
        classes.forEach((c, n) => s.add(new Option(templates[c].name + ' · stock', String(-2 - n))));
      }
      v.entries.forEach((a, i) => s.add(new Option(a.name || 'Untitled', String(i))));
      s.value = String(choices[mode ? 'stats' : 'fits'][k]);
      s.onchange = draw;
    }
    d.querySelector('.cvScroll')!.scrollTop = 0;
    draw();
  }
  campaignButton.onclick = () => {
    campaign = true;
    render();
  };
  stats.onclick = () => {
    campaign = false;
    mode = true;
    render();
  };
  fits.onclick = () => {
    campaign = false;
    mode = false;
    render();
  };
  close.textContent = direct ? 'Close' : 'Back to loadouts';
  close.onclick = () => d.close();
  d.onclose = () => d.remove();
  render();
  d.showModal();
  left.focus();
}

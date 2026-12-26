import { drivePreview } from './propulsion';
import { deferredFuel } from './section-cargo';
import { effective, rules, schedule } from './campaign-effects';
import type { Project } from './core';
import type { Variants } from './loadouts';
import { classes, templates, values, sizeOf } from './statistics';
import { campaignRows, tripError, fmt, type Trip, type Ops } from './campaign';
import { pickCampaign } from './campaign-library';

type Entry = { name: string; b: Ops; size?: ReturnType<typeof sizeOf> };
import { occupancy } from './operational';
export function attachCampaign(
  d: HTMLDialogElement,
  p: Project,
  v: Variants,
  others: Project[],
  hold?: import('./section-cargo').StoragePreview,
) {
  const [left, right] = d.querySelectorAll('select');
  const status = d.querySelector<HTMLElement>('footer span')!;
  const info = d.querySelector<HTMLElement>('#cvScope')!;
  const top = document.createElement('div');
  top.className = 'cpTrip';
  top.hidden = true;
  top.innerHTML = `<label>Distance · LY<input id="cpDistance" type="number" value="40" min="0" step="any"></label>
 <label>Days<input id="cpDays" type="number" value="30" min="0" step="any"></label>
 <label>Deployments<input id="cpDeploy" type="number" value="3" min="0"></label>
 <button id="cpBrowse">Find hull…</button>
 <details name="scenario"><summary>Personnel &amp; cargo</summary><div>
 <label>Crew aboard<input id="cpCrew" type="number" min="0" placeholder="Minimum"></label>
 <label>Marines<input id="cpMarines" type="number" min="0" value="0"></label>
 <label>Other cargo<input id="cpCargo" type="number" min="0" value="0" step="any"></label>
 <label>Fleet burn<input id="cpFleet" type="number" min="1" placeholder="Solo"></label></div></details>
 <details name="scenario" id="cpSim"><summary>Campaign modifiers &amp; repair reserve</summary><div>
 <label style="grid-column:span 2">Right ship · preview only<select id="cpEffect"></select></label>
 <label>Repairs · each<input id="cpExtra" type="number" value="0" min="0" step="any"></label>
 <button type="button" id="cpReset">Clear</button></div></details>`;
  info.after(top);
  const effect = top.querySelector('select')!;
  for (const [id, rule] of Object.entries(rules)) {
    effect.add(new Option(rule.label, id));
  }
  top.querySelector('#cpReset')!.addEventListener('click', () => {
    effect.value = 'base';
    read('Extra').value = '0';
    draw();
  });
  status.setAttribute('role', 'status');
  const read = (id: string) => top.querySelector<HTMLInputElement>('#cp' + id)!;
  const optional = (id: string) =>
    read(id).value === '' && !read(id).validity.badInput ? undefined : read(id).valueAsNumber;
  const entries: Entry[] = [
    ...v.entries.map((a) => ({ name: a.name, b: values(p), size: sizeOf(p) })),
    ...classes.map((c) => ({ name: templates[c].name + ' · stock', b: templates[c].values, size: c })),
    ...others.map((a) => ({
      name: a.hull.hullName + ' · open' + (a.statistics ? '' : ' · legacy'),
      b: values(a),
      size: sizeOf(a),
    })),
  ];
  let l =
      v.entries.length +
      Math.max(
        0,
        classes.findIndex((c) => c === sizeOf(p)),
      ),
    r = v.active;
  const intactIndex = entries.length;
  if (hold) {
    read('Cargo').value = String(hold.load);
    entries.push(
      { name: 'Intact assembly', b: values(p), size: sizeOf(p) },
      {
        name: 'Section preview',
        b: {
          ...values(p),
          ...drivePreview(values(p), hold.thrust ?? 100),
          cargo: hold.available,
          fuel: hold.tank,
          'max crew': hold.berths,
        },
        size: sizeOf(p),
      },
    );
    l = entries.length - 2;
    r = l + 1;
    top.querySelector('details')!.open = true;
    effect.disabled = true;
  }
  function draw() {
    l = +left.value;
    r = +right.value;
    const t: Trip = {
      distance: read('Distance').valueAsNumber,
      days: read('Days').valueAsNumber,
      deployments: read('Deploy').valueAsNumber,
      crew: optional('Crew'),
      marines: read('Marines').valueAsNumber,
      cargo: read('Cargo').valueAsNumber,
      fleet: optional('Fleet'),
    };
    const extra = read('Extra').valueAsNumber;
    const error =
      tripError(t) ||
      (!Number.isFinite(extra) || extra < 0 || extra > 1e7
        ? 'Repair reserve must be between 0 and 10,000,000.'
        : '');
    const body = d.querySelector('tbody')!;
    body.replaceChildren();
    status.classList.toggle('bad', !!error);
    if (error) {
      info.textContent = 'Check the trip values before comparing.';
      status.textContent = error;
      return;
    }
    const ref = entries[r],
      a = l === -1 ? ref : entries[l];
    const id = effect.value;
    const b = { ...ref, b: effective(ref.b, ref.size!, id) };
    const rows = campaignRows(a.b, t, extra),
      other = campaignRows(b.b, t, extra);
    const alerts = [schedule(a.b, t, extra), schedule(b.b, t, extra)];
    info.textContent =
      (p.statistics ? '' : 'Legacy cruiser · ') +
      (id === 'base'
        ? 'Base hulls · full tanks. Choose “Match baseline” to compare a ship with itself.'
        : 'Right ship · ' + rules[id].label + ' · ' + rules[id].why);
    const comparing = hold && l === intactIndex && r === intactIndex + 1;
    if (comparing) {
      info.textContent =
        'Trip checks use refillable capacity. Check excess fuel after damage. Repairs restore tank space only.';
    }
    const add = (name: string, x: string, y: string, warn = false) => {
      const tr = body.insertRow(),
        th = document.createElement('th');
      th.scope = 'row';
      th.textContent = name;
      tr.append(th);
      tr.classList.toggle('different', x !== y);
      for (const text of [x, y]) {
        const cell = tr.insertCell();
        cell.textContent = text;
        if (warn && text !== 'Within plan') {
          cell.classList.add('bad');
        }
      }
    };
    const alert = (i: number) => alerts[i].alerts.join(' · ') || 'Within plan';
    add('Trip checks', alert(0), alert(1), true);
    if (comparing && hold?.thrust !== undefined) {
      for (const [key, label] of [
        ['max speed', 'Combat speed · base'],
        ['acceleration', 'Acceleration · base'],
        ['max burn', 'Ship burn · base'],
      ] as const) {
        add(label, fmt(values(p)[key]), fmt(drivePreview(values(p), hold.thrust)[key]));
      }
    }
    if (hold || t.crew !== undefined || t.marines) {
      const [x, y] = alerts.map((z) => z.staff);
      add('Minimum crew', fmt(x.minimum), fmt(y.minimum));
      add('Personnel capacity', fmt(a.b['max crew']), fmt(b.b['max crew']));
      add('Crew + marines', x.crew + ' + ' + x.marines, y.crew + ' + ' + y.marines);
      add('Free berths', fmt(x.free), fmt(y.free));
      if (x.free < 0 || y.free < 0) {
        add('Overcrowding · supplies/day', fmt(x.daily), fmt(y.daily));
        add('Overcrowding · trip supplies', fmt(alerts[0].overcrowding), fmt(alerts[1].overcrowding));
        info.textContent =
          x.short || y.short
            ? 'Marines use berths but cannot fill crew jobs. Make room for the missing crew when planning transfers.'
            : 'Overcrowding can slow travel. Totals assume unchanged occupancy. Burn and readiness are base estimates.';
      } else if (x.short || y.short) {
        info.textContent = 'Marines cannot cover a crew shortage. Check your staffing before deploying.';
      }
    }
    if (hold && comparing) {
      const [normal, damaged] = [a.b, b.b].map((ship, i) =>
        occupancy(
          t.cargo ?? 0,
          alerts[i].staff.crew + alerts[i].staff.marines,
          ship.cargo,
          ship['max crew'],
        ),
      );
      add('Excess personnel', fmt(normal.people), fmt(damaged.people));
      add('Cargo above capacity', fmt(normal.cargo), fmt(damaged.cargo));
      if (normal.people || normal.cargo) {
        info.textContent +=
          ' This load exceeds intact capacity. Repairs alone cannot resolve it. Check fleet space.';
      } else if (damaged.people || damaged.cargo) {
        info.textContent += ' Repairing all sections restores enough space for this load.';
      }

      const range = (shipCosts: Ops) =>
        shipCosts['fuel/ly'] ? fmt(hold.aboard / shipCosts['fuel/ly']) + ' LY' : 'No base fuel use';
      add('Range · ' + fmt(hold.aboard) + ' aboard', range(a.b), range(b.b));
      add('Fuel capacity deferred · solo', '0', String(deferredFuel(hold.aboard, hold.tank)));
    }
    if (id !== 'base') {
      const labels: Partial<Record<keyof Ops, string>> = {
        'min crew': 'Min crew',
        'max crew': 'Max crew',
        'fuel/ly': 'Fuel / LY',
        'supplies/mo': 'Monthly upkeep',
        'cr %/day': 'Readiness / day',
        cargo: 'Cargo',
        fuel: 'Fuel capacity',
        'max burn': 'Burn',
      };
      for (const key of Object.keys(labels) as (keyof Ops)[]) {
        const delta = b.b[key] - ref.b[key];
        if (!delta) {
          continue;
        }
        const unit = key === 'cr %/day' ? '%' : '';
        add(
          labels[key]!,
          fmt(a.b[key]) + unit,
          fmt(b.b[key]) + unit + '  (' + (delta > 0 ? '+' : '−') + fmt(Math.abs(delta)) + unit + ')',
        );
      }
    }
    add('Readiness · projected', alerts[0].timeline, alerts[1].timeline);
    if (extra) {
      add('Repair reserve', fmt(extra), fmt(extra));
    }
    rows.forEach(([label, x], i) => add(label, x, other[i][1]));
    status.textContent =
      'Estimate · ' +
      b.name +
      ' needs ' +
      fmt(alerts[1].fuel) +
      ' fuel and ' +
      fmt(alerts[1].total) +
      ' supplies.';
  }
  function render() {
    d.querySelector('h2')!.textContent = 'Campaign performance';
    info.textContent = (p.statistics ? '' : 'Legacy cruiser export · ') + 'Temporary scenario';
    for (const [k, s] of [left, right].entries()) {
      s.replaceChildren();
      if (!k) {
        s.add(new Option('Match baseline', '-1'));
      }
      entries.forEach((e, i) => {
        if (!k || e.size) {
          s.add(new Option(e.name, String(i)));
        }
      });
      s.value = String(k ? r : l);
      s.onchange = draw;
    }
    const why = d.querySelector<HTMLDetailsElement>('#cvWhy')!;
    why.hidden = false;
    why.querySelector('summary')!.textContent = 'How are these estimates calculated?';
    const notes = why.querySelector('div')!;
    notes.replaceChildren();
    for (const text of [
      'RC10 test · Kestrel lost 12 readiness points and recovered at 5 per day. Efficiency Overhaul raised the measured rate to 7.5. Other hulls are estimates.',
      'Scenarios are temporary. Match baseline follows the right selection. Parentheses show changes against the right ship’s own base. Effects assume standard military hulls. Game references stay on the left. Only the selected effect is modeled. No fitting or compatibility check.',
      'Readiness starts at 70%. Deployments start on day zero at equal intervals. Low is the lowest post-deployment value. End includes the last recovery interval. This is a planning check, not an eligibility guarantee.',
      'Repair supplies are a one-time reserve per ship. Readiness recovery and section repairs run on separate timelines. A section can return before full health. The fleet repair estimate may understate the time to restore a section. Terrain and damage costs are not predicted.',
      'Fuel uses straight-line hyperspace distance × base fuel per light-year. A shortfall is the extra fuel beyond one tank.',
      'Maintenance uses a 30-day month. Each deployment budgets one base recovery. Actual readiness loss can exceed this. Max upkeep days uses remaining cargo after other goods and deployment reserves. Cargo reserves whole supplies. Damage repairs and emergency travel are extra.',
      'Readiness recovery divides deployment loss by daily recovery. Crew shortages and overloads can affect actual performance. Fleet burn shows the slower base limit.',
      'Blank crew assumes the minimum for each ship. Crew and marines share berths. Only crew meet staffing requirements. Negative free berths mean overcrowding. The fleet can share spare space. No casualty forecast is applied.',
      'Actual trips may include storms, emergency travel, other skills and scripts. Overcrowding may slow the fleet. Burn excludes this penalty. RC10 overcrowding adds 0.1 supplies per person per day, up to 50. Other overload costs and mothballing are excluded.',
    ]) {
      const line = document.createElement('p');
      line.textContent = text;
      notes.append(line);
    }
    draw();
  }
  top.oninput = draw;
  top.querySelector<HTMLButtonElement>('#cpBrowse')!.onclick = () =>
    pickCampaign((name, b) => {
      const found = entries.findIndex((e) => !e.size && e.name === name);
      l = found < 0 ? entries.push({ name, b }) - 1 : found;
      if (found >= 0) {
        entries[found] = { name, b };
      }
      render();
      left.focus();
    });
  return { top, render };
}

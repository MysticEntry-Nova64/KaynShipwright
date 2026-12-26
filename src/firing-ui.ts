import { activationAdvice, conditions } from './activation';
import { controllerGuide } from './fire-control';
import { pathCanvas } from './path-canvas';
import { pathState } from './path-model';
import { firingPlan } from './firing';
import type { Project } from './core';
import type { Preset } from './loadouts';
export function diagnostics(project: Project, preset: Preset) {
  const view = document.createElement('dialog');
  view.className = 'labReview firing';
  view.setAttribute('aria-labelledby', 'fTitle');
  view.innerHTML = `<small>LOADOUTS / RC10 STOCK ESTIMATE</small><h2 id="fTitle">Firing diagnostics</h2>
 <div class="loRow"><label>Group<select id="fGroup"></select></label><label>Mount<select id="fMount"></select></label>
 <label>Target distance · units<input id="fDistance" type="number" min="0" max="50000" value="800"></label>
 <label>Bearing · ° port<input id="fBearing" type="number" min="-180" max="180" value="0"></label></div>
 <p class="hint">Drag to aim · Scroll to zoom · Middle drag to pan · 0° forward · Distances measured from each mount.</p>
 <details id="fObstacle"><summary>Check a friendly ship in the firing path</summary>
 <p class="hint">Opening this section adds a temporary circle. Enter offsets from your hull center. This checks a straight aim line, not projectile physics.</p>
 <div class="loRow"><label>Forward<input type="number" min="-50000" max="50000" value="260"></label><label>Port<input type="number" min="-50000" max="50000" value="0"></label><label>Radius<input type="number" min="1" max="5000" value="80"></label></div></details>
 <details id="motion"><summary>Moving target · Estimate lead</summary><div class="loRow"><label>Forward units/s<input id="advance" type="number" min="-5000" max="5000" value="0"></label><label>Port units/s<input id="drift" type="number" min="-5000" max="5000" value="160"></label></div><p class="hint">Relative to your ship. Blue rings show predicted aim at constant velocity. Heavy Needler, Chaingun, Heavy Mauler and light/heavy autocannons. Needler estimates start on axis with a fixed hull. Live turn rates vary. Forced shots can miss even when autofire waits. Range and arc above each lead refer to the current target.</p></details>
 <details id="fSymptoms"><summary>Why isn't it firing?</summary>
 <label>Observed in combat <select id="fCondition"><option value="">Choose a condition</option></select></label>
 <p class="hint" id="fAdvice" role="status"></p></details>
 <div class="fGrid"><canvas width="560" height="510" aria-label="Group arcs and target. See adjacent readings."></canvas><aside><div class="loRow"><label>Target radius<input id="fRadius" type="number" min="0" max="5000" value="0"></label><button id="fFit">Fit paths</button><button id="fLive" aria-pressed="false">On ship</button></div><section aria-live="polite"></section></aside></div>
 <p class="hint">Solid = center in reach. Dashed = check aim or crossing. From mount origins. Check ammo, cooldown, damage, flux and overload in combat. Muzzle offsets and AI decisions can change the outcome.</p>
 <details><summary>Why might a weapon stay silent?</summary><p>A predicted hit needs enough time to aim. The marker estimates a shot fired now. Turning, muzzle offsets and changing velocity can shift it. Check group selection, autofire, ammunition, reload and flux. Venting, overload, disabled mounts and phase state can interrupt fire. Inspect the controller on a damaged assembly. In the RC10 trial both ships ignored the invulnerable target with their Needlers. Removing its hull damage immunity restored autonomous fire. Check target eligibility in combat.</p><p>In the RC10 trial an alternating group fired only one slot under a held command. Try pulsing fire or separate groups. With a friendly crossing, ship AI paused fire while group autofire still hit the ally. Check both modes.</p></details>
 <button id="fBack">Back to loadouts</button>`;
  document.body.append(view);
  const select = view.querySelector('select')!,
    list = view.querySelector('section')!,
    canvas = view.querySelector('canvas')!;
  const obstacle = view.querySelector<HTMLDetailsElement>('#fObstacle')!;
  const motion = view.querySelector<HTMLDetailsElement>('#motion')!;
  const [advance, drift] = Array.from(motion.querySelectorAll('input'));
  motion.ontoggle = () => draw();
  obstacle.ontoggle = () => draw();
  const [distance, bearing, bow, left, radius] = Array.from(view.querySelectorAll('input'));
  preset.groups.forEach((g, index) =>
    select.add(new Option(index + 1 + ' · ' + g.mode + (g.auto ? ' · Auto' : ''), String(index))),
  );
  select.value = String(preset.fits[0]?.group ?? 0);
  const mount = view.querySelector<HTMLSelectElement>('#fMount')!;
  const size = view.querySelector<HTMLInputElement>('#fRadius')!;
  const preview = pathCanvas(canvas, project, (gap, angle) => {
    distance.value = String(gap);
    bearing.value = String(angle);
    draw();
  });
  view.querySelector<HTMLButtonElement>('#fFit')!.onclick = preview.fit;
  const live = view.querySelector<HTMLButtonElement>('#fLive')!;
  const editor = document.querySelector<SVGSVGElement>('#canvas')!;
  function align() {
    if (!view.classList.contains('onShip')) {
      return;
    }
    const box = editor.getBoundingClientRect();
    const base = view.getBoundingClientRect();
    const ratio = view.offsetWidth / base.width;
    Object.assign(canvas.style, {
      left: (box.left - base.left) * ratio + 'px',
      top: (box.top - base.top) * ratio + 'px',
      width: box.width * ratio + 'px',
      height: box.height * ratio + 'px',
    });
    preview.align(editor);
  }
  const track = new ResizeObserver(align);
  function toggle() {
    const active = view.classList.toggle('onShip');
    document.body.classList.toggle('livePaths', active);
    live.textContent = active ? 'Back to plot' : 'On ship';
    live.setAttribute('aria-pressed', String(active));
    view.querySelector<HTMLButtonElement>('#fFit')!.hidden = active;
    if (active) {
      view.scrollTop = 0;
      track.observe(editor);
      align();
    } else {
      track.disconnect();
      canvas.removeAttribute('style');
      preview.align();
    }
  }
  live.onclick = toggle;
  view.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) {
        return;
      }
      if (view.classList.contains('onShip')) {
        toggle();
        live.focus();
      } else {
        view.close();
      }
    }
  };
  view.oncancel = (e) => {
    if (view.classList.contains('onShip')) {
      e.preventDefault();
      toggle();
      live.focus();
    }
  };
  const condition = view.querySelector<HTMLSelectElement>('#fCondition')!;
  const advice = view.querySelector<HTMLElement>('#fAdvice')!;
  for (const [key, name] of conditions) {
    condition.add(new Option(name, key));
  }
  let previous = -1;
  select.add(new Option('All groups', '-1'));

  function draw() {
    list.replaceChildren();
    let reachable = false,
      evaluated = false;
    const resetCondition = previous !== Number(select.value);
    if (resetCondition) {
      condition.value = '';
    }
    const updateAdvice = (text: string) => {
      if (advice.textContent !== text) {
        advice.textContent = text;
      }
    };
    drawRows();
    function drawRows() {
      preview.draw(undefined, false);
      function line(text: string, heading = false) {
        const el = document.createElement(heading ? 'strong' : 'div');
        el.textContent = text;
        list.append(el);
      }
      if (!distance.checkValidity() || !bearing.checkValidity() || !distance.value || !bearing.value) {
        line('Use 0–50,000 units and −180° to 180°.');
        return;
      }
      if (!size.value || !size.checkValidity()) {
        line('Enter a target radius from 0 to 5,000 units.');
        return;
      }
      if (motion.open && [advance, drift].some((field) => !field.value || !field.checkValidity())) {
        line('Use whole velocities between −5000 and 5000.');
        return;
      }
      const plan = firingPlan(
        project,
        preset,
        Number(select.value),
        distance.valueAsNumber,
        bearing.valueAsNumber,
        motion.open ? { forward: advance.valueAsNumber, port: drift.valueAsNumber } : undefined,
      );
      const reset = previous !== Number(select.value);
      if (reset) {
        previous = Number(select.value);
        mount.replaceChildren(
          new Option('All mounts', ''),
          ...plan.rows.map((row) => new Option(row.id, row.id)),
        );
      }
      if (mount.value) {
        plan.rows = plan.rows.filter((row) => row.id === mount.value);
      }
      if (!plan.rows.length) {
        line('No fitted weapons in this group.');
        return;
      }
      if (obstacle.open && [bow, left, radius].some((field) => !field.value || !field.checkValidity())) {
        line('Enter valid offsets and a positive radius.');
        return;
      }
      const blocker = obstacle.open
        ? { forward: bow.valueAsNumber, port: left.valueAsNumber, radius: radius.valueAsNumber }
        : null;
      if (previous >= 0) {
        line(controllerGuide(preset.groups[Number(select.value)], plan.rows.length));
      }
      if (plan.mixed && !mount.value && previous >= 0) {
        line(
          'Mixed ranges · A linked group can fire even if one weapon falls short. Split the group for independent control.',
          true,
        );
      }
      preview.draw({ plan, radius: size.valueAsNumber, friend: blocker }, reset);
      for (const row of plan.rows) {
        if (row.problem) {
          line(row.id + ' · ' + row.problem);
          continue;
        }
        const { crosses, rim } = pathState(row, plan, size.valueAsNumber, blocker);
        evaluated = true;
        if (rim || (!row.beyond && !row.outside)) {
          reachable = true;
        }
        const state =
          [row.beyond ? 'Beyond range' : '', row.outside ? 'Outside arc' : '']
            .filter(Boolean)
            .join(' · ') || 'Within range and arc';
        line(
          row.id +
            ' · ' +
            row.name +
            '\n' +
            Math.round(row.gap) +
            ' units to target / ' +
            Math.round(row.range) +
            ' range · ' +
            row.arc +
            '°\n' +
            (rim
              ? 'Conditional · Target edge only'
              : row.outside || row.beyond
                ? 'Restricted · ' + state
                : 'Within range and arc · Check target acquisition') +
            (crosses ? '\nPossible interference · Friendly circle crosses aim line.' : '') +
            (row.bonus ? '\nRangefinder +' + row.bonus + ' before multipliers.' : '') +
            (row.lead
              ? '\n' + row.lead.text + (row.lead.tracking ? '\n' + row.lead.tracking : '')
              : '') +
            (row.boost ? '\nAmmo Feeder · 2× rate, ½ flux per shot at peak' : ''),
        );
      }
    }
    updateAdvice(
      !evaluated
        ? 'Check the target inputs and fitted mounts below before assessing fire.'
        : activationAdvice(condition.value, reachable) ||
            'Choose what you saw. This guide uses your input, without reading a live battle or changing your ship.',
    );
  }
  view.oninput = (event) => {
    if (event.target === mount) {
      condition.value = '';
    }
    draw();
  };

  view.querySelector<HTMLButtonElement>('#fBack')!.onclick = () => view.close();
  view.onclose = () => {
    document.body.classList.remove('livePaths');
    track.disconnect();
    preview.dispose();
    view.remove();
  };
  view.showModal();
  draw();
}

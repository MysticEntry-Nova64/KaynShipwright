import { previewBurst } from './preview-burst';
import { defaults, present, read, save, themes, type Preferences } from './preferences';
import { steps } from './marker-math';
import { scales, densities } from './interface-layout';
export function installSettings(returnToCanvas: () => void) {
  const dialog = document.createElement('dialog');
  dialog.id = 'preferences';
  dialog.setAttribute('aria-labelledby', 'prefTitle');
  dialog.innerHTML = `
 <div class="prefHead"><h2 id="prefTitle">Settings</h2><button aria-label="Close settings" data-cancel>×</button></div>
 <div class="prefBody">
 <fieldset><legend>Appearance</legend>
 <div class="swatches">${themes.map((t) => `<label class="skin"><input type="radio" name="theme" value="${t.id}"><span class="sample" data-skin="${t.id}"><i></i><i></i><i></i></span><strong>${t.name}</strong></label>`).join('')}</div>
 <p id="prefTheme" aria-live="polite"></p>
 </fieldset>
 <fieldset><legend>Interface</legend>
 <label>Interface scale<select name="scale" aria-describedby="scaleNote scaleHelp">${scales.map((n) => `<option value="${n}">${n}%</option>`).join('')}</select></label>
 <label>Workspace density<select name="density">${densities.map((n) => `<option value="${n}">${n[0].toUpperCase() + n.slice(1)}</option>`).join('')}</select></label>
 <span id="scaleHelp" hidden>Changes interface size. Ship data and canvas zoom stay unchanged. The scale may be limited to fit the window.</span>
 <p id="scaleNote" role="status"></p>
 </fieldset>
 <fieldset><legend>Canvas</legend>
 <label>Grid contrast<select name="grid"><option value="soft">Soft</option><option value="standard">Standard</option><option value="strong">Strong</option></select></label>
 <label>Motion<select name="motion"><option value="system">Follow system</option><option value="reduce">Reduced</option></select></label>
 </fieldset>
 <fieldset><legend>Editing</legend>
 <label>Arrow key movement<select id="nudgeStep" name="step" aria-describedby="movementHelp">${steps.map((n) => `<option value="${n}">${n} ${n === 1 ? 'unit' : 'units'}</option>`).join('')}</select></label>
 <p id="movementHelp"></p>
 <label>Contextual help<select name="tips"><option value="quick">Quick · 0.3 s</option><option value="normal">Standard · 0.65 s</option><option value="slow">Relaxed · 1.2 s</option><option value="off">Off</option></select></label>
 </fieldset>
 <p id="prefStatus" role="status"></p></div>
 <div class="prefActions"><button id="prefDefaults">Restore defaults</button><button data-cancel>Cancel</button><button id="prefApply" class="primary">Apply</button></div>`;
  document.body.append(dialog);
  const help = dialog.querySelector<HTMLElement>('#movementHelp')!;
  const status = dialog.querySelector<HTMLElement>('#prefStatus')!;
  let applied = read(),
    draft = { ...applied };
  let shown = applied.scale;
  const preview = previewBurst<number>((scale) => {
    shown = scale;
    present({ ...draft, scale });
  });
  function settle() {
    preview.cancel();
    shown = draft.scale;
    present(draft);
  }
  const display = (field?: string) => {
    if (!field) {
      settle();
    } else if (field === 'scale') {
      preview.request(draft.scale);
    } else {
      present({ ...draft, scale: shown });
    }
    const fast = draft.step * 10;
    help.textContent = `Select an object and use the arrow keys to move it. Shift moves ${fast} ${fast === 1 ? 'unit' : 'units'} per press. Hold an arrow for one continuous move you can undo.`;
    for (const el of dialog.querySelectorAll<HTMLInputElement | HTMLSelectElement>('select,input')) {
      if (el instanceof HTMLInputElement) {
        el.checked = el.value === draft.theme;
      } else {
        el.value = String(draft[el.name as keyof Preferences]);
      }
    }
    dialog.querySelector('#prefTheme')!.textContent =
      themes.find((t) => t.id === draft.theme)!.hint + ' · Canvas stays dark.';
    delete status.dataset.error;
    status.textContent = 'Preview only until you apply. Ship files stay unchanged.';
  };
  const rollback = () => {
    draft = { ...applied };
    settle();
    dialog.close();
  };
  const openSettings = () => {
    if (dialog.open) {
      return;
    }
    applied = read();
    draft = { ...applied };
    display();
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>('input:checked')!.focus();
  };
  document.getElementById('brandSettings')!.onclick = openSettings;
  dialog.onchange = (e) => {
    const c = e.target as HTMLInputElement;
    draft = { ...draft, [c.name]: c.name === 'step' || c.name === 'scale' ? Number(c.value) : c.value };
    display(c.name);
  };
  dialog.oncancel = (e) => {
    e.preventDefault();
    rollback();
  };
  dialog.onclose = () => {
    if (!dialog.open) {
      draft = { ...applied };
      settle();
    }
  };
  for (const b of dialog.querySelectorAll<HTMLButtonElement>('[data-cancel]')) {
    b.onclick = rollback;
  }
  dialog.querySelector<HTMLButtonElement>('#prefDefaults')!.onclick = () => {
    draft = { ...defaults };
    display();
  };
  dialog.querySelector<HTMLButtonElement>('#prefApply')!.onclick = () => {
    settle();
    try {
      save(localStorage, draft);
    } catch {
      status.dataset.error = 'true';
      status.textContent =
        'Could not save settings. Check profile access or version, then retry or cancel.';
      return;
    }
    const changedStep = draft.step !== applied.step;
    applied = { ...draft };
    dialog.close();
    if (changedStep) {
      returnToCanvas();
    }
  };
  return { movementStep: () => applied.step };
}

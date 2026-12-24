window.pickerRestore = async (panel, call, folder, refresh) => {
  const dialog = document.createElement('dialog');
  dialog.className = 'restoreCard';
  dialog.setAttribute('aria-labelledby', 'recoverHeading');
  dialog.innerHTML =
    '<small>INTERRUPTED SAVE</small><h2 id="recoverHeading">Recover design</h2><img hidden alt=""><strong></strong><p role="status">Checking the previous design…</p><footer><button>Later</button><button class="primary" disabled>Restore as copy</button></footer>';
  panel.append(dialog);
  const [later, restore] = dialog.querySelectorAll('button'),
    status = dialog.querySelector('p');
  dialog.onclose = () => dialog.remove();
  later.onclick = () => dialog.close();
  dialog.oncancel = (e) => {
    if (later.disabled) {
      e.preventDefault();
    }
  };
  dialog.showModal();
  const result = await call('inspectRecovery', folder);
  if (!dialog.open) {
    return;
  }
  if (!result?.key) {
    status.textContent = result?.error || 'Cannot verify the previous file.';
    return;
  }
  dialog.querySelector('strong').textContent = result.title;
  const table = document.createElement('table');
  table.setAttribute('aria-label', 'Project comparison');
  ['Design', 'Modified', 'Mounts', 'Engines'].forEach((label, index) => {
    const row = table.insertRow();
    const head = document.createElement('th');
    head.scope = 'row';
    head.textContent = label;
    row.append(head);
    for (const values of [result.comparison, result.previous]) {
      row.insertCell().textContent = values?.[index] ?? '—';
    }
  });
  const header = table.createTHead().insertRow();
  for (const label of ['Property', 'Current', 'Recovery']) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = label;
    header.append(cell);
  }
  status.before(table);
  dialog.querySelector('strong').textContent = result.name;
  status.textContent = result.current + ' A numbered copy will be saved in this folder.';
  if (result.image) {
    const img = dialog.querySelector('img');
    img.src = result.image;
    img.hidden = false;
  }
  restore.disabled = false;
  restore.onclick = async () => {
    restore.disabled = later.disabled = true;
    const answer = await call('restoreCopy', { folder, key: result.key });
    later.disabled = false;
    if (answer?.name) {
      dialog.close();
      await refresh(answer.name);
    } else {
      status.textContent = answer?.error || 'Copy failed. Original files retained.';
    }
  };
};

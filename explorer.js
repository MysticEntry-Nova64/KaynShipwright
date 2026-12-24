window.shipFiles?.listen((model) => {
  const panel = document.createElement('dialog');
  panel.className = 'explorer';
  panel.setAttribute('aria-labelledby', 'explorerTitle');
  const review = Boolean(model.conflicts);
  const saving = model.mode === 'save';
  const folder = model.mode === 'folder';
  const title = model.title || (saving ? 'Save a copy' : 'Choose a file');
  const primary = folder ? 'Choose folder' : saving ? 'Save' : 'Open';
  panel.innerHTML =
    '<header><div><small>SHIPWRIGHT &nbsp; / &nbsp; FILES</small><h2 id="explorerTitle"></h2></div><button id="leave">Cancel</button></header>' +
    (review
      ? '<p>Replacing a file overwrites its contents. Choose what to do with each existing ship.</p><section class="decisions"></section>'
      : '<div class="trail"><button id="back" aria-label="Back">←</button><button id="forward" aria-label="Forward">→</button><button id="up" aria-label="Parent folder">↑</button><div id="path"></div><input hidden id="address" aria-label="Folder path"><button id="editPath" title="Edit path · Ctrl + L" aria-label="Edit path">✎</button><button id="favorite" disabled aria-label="Add favorite">☆</button><button id="create">New folder</button></div>' +
        '<div id="newFolder" hidden><input aria-label="New folder name" placeholder="Folder name"><button>Create</button></div>' +
        '<section class="library"><div class="locations" role="navigation" aria-label="Locations"><small>LOCATIONS</small></div><div class="contents"><div class="fileSearch"><input id="query" type="search" placeholder="Search this folder" aria-label="Search this folder"><select id="displayMode" aria-label="File view"><option value="compact">Compact</option><option value="details">Details</option><option value="gallery">Gallery</option></select></div><div id="entries" role="group" aria-label="Files and folders"></div></div><aside><small>SHIP PREVIEW</small><img alt="" hidden><p>Choose a design to see its details.</p></aside></section>' +
        '<label id="filename">File name<input id="name"></label>') +
    '<p role="status" id="notice"></p><footer><button id="system">Windows dialog…</button><button class="primary" id="commit"></button></footer>';
  const get = (id) => panel.querySelector('#' + id);
  const call = (op, value) => window.shipFiles.act(model.token, op, value);
  const message = (text) => {
    get('notice').textContent = text;
  };
  const action = get('commit');
  get('explorerTitle').textContent = review ? 'Review file conflicts' : title;
  let views, releaseListing;
  const close = () => {
    views?.reset();
    releaseListing?.();
    if (panel.open) {
      panel.close();
    }
    panel.remove();
  };
  let busy = false,
    confirming = false;
  async function submit(op, value) {
    if (busy && op !== 'cancel') {
      return;
    }
    busy = true;
    try {
      const result = await call(op, value);
      if (!panel.open) {
        return;
      }
      if (result?.error) {
        message(result.error);
        confirming = false;
        action.textContent = primary;
      } else if (result?.confirm) {
        message('“' + get('name').value + '” already exists. Replace it or enter a new name.');
        confirming = true;
        action.textContent = 'Replace';
        get('name').focus();
      } else {
        close();
      }
    } finally {
      busy = false;
    }
  }
  get('leave').onclick = () => submit('cancel');
  panel.oncancel = (event) => {
    event.preventDefault();
    submit('cancel');
  };
  panel.onkeydown = (event) => event.stopPropagation();
  document.body.append(panel);
  if (review) {
    get('system').hidden = true;
    const choices = model.conflicts.map(({ file, incoming, existing }) => {
      const row = document.createElement('label');
      const select = document.createElement('select');
      for (const [name, value] of [
        ['Keep both', 'copy'],
        ['Skip', 'skip'],
        ['Replace', 'replace'],
      ]) {
        select.add(new Option(name, value));
      }
      const text = document.createElement('span');
      const heading = document.createElement('strong');
      heading.textContent = 'Existing: ' + (existing || 'Unknown') + '   ·   Incoming: ' + incoming;
      text.append(heading, document.createElement('br'), file);
      row.append(text, select);
      panel.querySelector('section').append(row);
      return select;
    });
    const describe = () => {
      const count = choices.filter((choice) => choice.value === 'replace').length;
      action.textContent = count ? 'Replace ' + count + ' and continue' : 'Continue';
      message(
        count ? 'The selected originals will be replaced.' : 'Existing files will be preserved.',
      );
    };
    panel.onchange = describe;
    describe();
    action.onclick = () =>
      submit(
        'review',
        choices.map((choice) => choice.value),
      );
    panel.showModal();
    get('leave').focus();
    return;
  }
  const input = get('name'),
    query = get('query'),
    entries = get('entries');
  const preview = panel.querySelector('aside'),
    image = preview.querySelector('img');
  input.value = model.name || '';
  get('filename').hidden = !saving;
  preview.hidden = folder || saving;
  confirming = false;
  action.textContent = primary;
  const nav = panel.querySelector('.locations');
  let candidates = [],
    rows = [],
    selected = '',
    epoch = 0;
  const metadata = window.pickerInfo(call, render);
  const sort = metadata.sort;
  const clear = () => {
    epoch++;
    selected = '';
    image.hidden = true;
    image.removeAttribute('src');
    preview.querySelector('p').textContent = 'Choose a design to see its details.';
    confirming = false;
    action.textContent = primary;
    action.disabled = !saving && !folder;
  };

  releaseListing = () => {
    clear();
    metadata.clear();
    entries.replaceChildren();
  };
  const mode = get('displayMode');
  if (saving || folder) {
    mode.lastChild.remove();
  }
  const preference = 'shipwright.files.' + model.mode;
  const preferred = localStorage.getItem(preference);
  if (Array.from(mode.options).some((option) => option.value === preferred)) {
    mode.value = preferred;
  }
  entries.dataset.mode = mode.value;
  mode.onchange = () => {
    localStorage.setItem(preference, mode.value);
    entries.dataset.mode = mode.value;
    render();
  };
  function render() {
    views?.reset();
    views = mode.value === 'compact' ? null : window.pickerViews(entries, call);
    clear();
    entries.replaceChildren();
    const search = query.value.toLowerCase();
    const matches = rows.filter(([name]) => name.toLowerCase().includes(search));
    metadata.arrange(matches);
    let count = 0;
    function more() {
      const end = Math.min(count + 80, matches.length);
      while (count < end) {
        const [name, dir] = matches[count++];
        const button = document.createElement('button');
        button.textContent = name;
        button.title = name;
        if (candidates.includes(name)) {
          button.textContent = 'Recover design…  ·  ' + name.slice(-6);
        }
        if (!dir) {
          button.dataset.kind = name.toLowerCase().endsWith('.assembly.json')
            ? 'assembly'
            : name.toLowerCase().endsWith('.shipwright.json')
              ? 'project'
              : 'file';
        }
        button.className = dir ? 'directory' : 'document';
        button.onclick = async () => {
          if (candidates.includes(name)) {
            await window.pickerRestore(panel, call, name, async (restored) => {
              await navigate('list');
              query.value = restored;
              render();
              entries.firstElementChild?.click();
            });
            return;
          }
          if (dir) {
            await navigate('child', name);
            return;
          }
          clear();
          selected = name;
          message(name);
          const previous = entries.querySelector('.chosen');
          previous?.classList.remove('chosen');
          previous?.removeAttribute('aria-current');
          button.setAttribute('aria-current', 'true');
          button.classList.add('chosen');
          action.disabled = !saving;
          if (saving) {
            input.value = name;
            return;
          }
          const serial = epoch;
          // Only the last selection before the next paint needs a detail read.
          await new Promise((resolve) => requestAnimationFrame(resolve));
          if (serial !== epoch || !panel.open) {
            return;
          }
          const result = await call('preview', name);
          if (serial !== epoch || !panel.open) {
            return;
          }
          action.disabled = false;
          preview.querySelector('p').textContent =
            result?.summary || 'Preview unavailable. Open to validate.';
          if (
            (result?.assembly || name.toLowerCase().endsWith('.assembly.json')) &&
            model.title === 'Open project'
          ) {
            action.disabled = true;
            message('Open this file through Ship assembly → Open assembly.');
          }
          if (/\.(variant|skin)$/i.test(name)) {
            action.disabled = true;
          }
          if (result?.blocked) {
            action.disabled = true;
            message('Read only · ' + result.summary.split('Read only · ').pop());
          }
          if (result?.layers) {
            try {
              result.image = await window.pickerArt(
                result.layers,
                () => serial === epoch && panel.open,
              );
            } catch {
              if (serial === epoch && panel.open) {
                message('Could not render assembly.');
              }
            }
            if (serial !== epoch || !panel.open) {
              return;
            }
          }
          if (result?.image) {
            image.src = result.image;
            image.hidden = false;
          }
        };
        if (
          !dir &&
          !saving &&
          !/\.(skin|variant|ship)$/i.test(name) &&
          !name.toLowerCase().endsWith('.assembly.json')
        ) {
          button.ondblclick = () => submit('select', name);
        }
        entries.append(button);
        views?.display(button, dir);
      }
      if (count < matches.length) {
        const next = document.createElement('button');
        next.textContent = 'Show more…';
        next.onclick = () => {
          next.remove();
          const first = count;
          more();
          entries.children[first]?.focus();
        };
        entries.append(next);
      }
      metadata.update(rows, entries);
    }
    more();
    message(
      candidates.length
        ? 'Recovery folder found. Open it to inspect a previous design.'
        : matches.length +
            (matches.length === 1 ? ' item  ·  ' : ' items  ·  ') +
            (folder
              ? 'Folders'
              : saving
                ? 'Save a design'
                : model.extensions.map((ext) => '.' + ext).join('  ')),
    );
  }
  const showPlaces = window.pickerPlaces(panel, call, navigate);
  const showPath = window.pickerPath(panel, navigate);
  async function navigate(op, value) {
    if (busy) {
      return;
    }
    busy = true;
    entries.inert = true;
    action.disabled = true;
    entries.setAttribute('aria-busy', 'true');
    message('Reading folder…');
    try {
      const data = await call(op, value);
      if (!panel.open) {
        return;
      }
      if (data?.error) {
        render();
        message(
          data.error.includes('ENOENT')
            ? 'Folder or file unavailable. Check the path or remove the saved location.'
            : data.error,
        );
        return;
      }
      candidates = data.candidates || [];
      metadata.clear();
      rows = data.rows;
      entries.scrollTop = 0;
      showPath(data);
      showPlaces(data.bookmarks, data.folder);
      get('back').disabled = !data.back;
      get('forward').disabled = !data.forward;
      get('newFolder').hidden = true;
      query.value = data.highlight || '';
      render();
      if (data.highlight) {
        Array.from(entries.children)
          .find((button) => button.title === data.highlight)
          ?.click();
      }
      query.focus();
    } finally {
      entries.inert = false;
      entries.removeAttribute('aria-busy');
      if (saving || folder) {
        action.disabled = false;
      }
      busy = false;
    }
  }
  for (const name of model.places) {
    const button = document.createElement('button');
    button.textContent = name;
    button.onclick = () => navigate('place', name);
    nav.append(button);
  }
  mode.before(sort);
  if (!folder && !saving) {
    const view = document.createElement('button');
    view.id = 'view';
    view.textContent = 'List only';
    view.onclick = () => {
      preview.hidden = !preview.hidden;
      view.textContent = preview.hidden ? 'Show preview' : 'List only';
    };
    nav.append(view);
  }
  for (const op of ['back', 'forward', 'up']) {
    get(op).onclick = () => navigate(op);
  }
  get('create').onclick = () => {
    const box = get('newFolder');
    box.hidden = !box.hidden;
    box.querySelector('input').focus();
  };
  get('newFolder').querySelector('button').onclick = () =>
    navigate('mkdir', get('newFolder').querySelector('input').value);
  get('system').onclick = () => submit('native');
  action.onclick = () =>
    submit(saving && confirming ? 'replace' : 'select', saving ? input.value : selected);
  input.oninput = () => {
    confirming = false;
    action.textContent = primary;
    message('Choose a file name.');
  };
  query.oninput = render;
  query.onkeydown = (event) => {
    if (event.key === 'ArrowDown') {
      entries.firstChild?.focus();
    }
  };
  entries.onkeydown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      (event.key === 'ArrowDown'
        ? event.target.nextElementSibling
        : event.target.previousElementSibling
      )?.focus();
    }
  };
  panel.showModal();
  navigate('list');
});

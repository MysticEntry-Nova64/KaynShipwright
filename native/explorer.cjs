const fs = require('node:fs/promises');
const path = require('node:path');
const { boundedRead } = require('./file-io.cjs');
const { inspect } = require('./destinations.cjs');

function leaf(name) {
  if (
    typeof name !== 'string' ||
    !name ||
    /[\\/:*?"<>|\x00-\x1f]|[. ]$/.test(name) ||
    /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)
  ) {
    throw Error('Choose a valid file name.');
  }
  return name;
}

function breadcrumbs(folder, testRoot) {
  const paths = [];
  for (let target = folder; ; target = path.dirname(target)) {
    paths.unshift({ label: path.basename(target) || target, target });
    if (target === testRoot || path.dirname(target) === target) {
      break;
    }
  }
  return paths;
}
function install({ win, ipcMain, app, native, testRoot, location }) {
  const saved = require('./publication.cjs').owners();
  const recent = new Map();
  const bookmarks = require('./picker-places.cjs').places(app.getPath('userData'));
  let active;
  let serial = 0;
  function check(event) {
    if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) {
      throw Error('Unknown file request');
    }
  }
  function ask(model, state = {}) {
    if (active) {
      throw Error('Finish the open file dialog first.');
    }
    const token = ++serial;
    return new Promise((resolve) => {
      active = { ...state, token, resolve, details: require('./picker-details.cjs').detailSlot() };
      win.webContents.send('explore', { ...model, token });
    });
  }
  function finish(state, result) {
    if (active === state) {
      state.details.clear();
      active = null;
      state.resolve(result);
    }
  }
  win.webContents.on('did-start-loading', () => {
    saved.clear();
    if (active) {
      finish(active, null);
    }
  });
  win.webContents.on('destroyed', () => {
    if (active) {
      finish(active, null);
    }
  });
  const review = (conflicts) => ask({ conflicts }, { review: true });
  async function choose(options, mode) {
    const key = options.title || path.extname(options.defaultPath || '');
    const places = testRoot
      ? { Projects: testRoot }
      : {
          Documents: app.getPath('documents'),
          Desktop: app.getPath('desktop'),
          Downloads: app.getPath('downloads'),
        };
    const game = !testRoot && (await location.get()).installation;
    if (game) {
      places.Starsector = game;
      places.Mods = path.join(game, 'mods');
    }
    const extensions = options.filters?.[0]?.extensions || [];
    const ext = (name) =>
      (options.title === 'Open project' && /\.(skin|variant)$/i.test(name)) ||
      extensions.some((suffix) => name.toLowerCase().endsWith('.' + suffix));
    const previous = recent.get(key);
    const folder =
      previous && (await fs.lstat(previous).catch(() => null))?.isDirectory()
        ? previous
        : Object.values(places)[0];
    const state = { mode, ext, places, folder, history: [folder], cursor: 0, options };
    const selection = await ask(
      {
        mode,
        places: Object.keys(places),
        title: options.title,
        name: options.defaultPath,
        extensions,
      },
      state,
    );
    if (!selection) {
      return { canceled: true, filePaths: [] };
    }
    if (selection.native) {
      if (mode !== 'save') {
        return native.showOpenDialog(win, options);
      }
      const answer = await native.showSaveDialog(win, {
        title: options.title,
        defaultPath: options.defaultPath,
      });
      if (answer.canceled) {
        return answer;
      }
      const stamp = await inspect(answer.filePath);
      if (stamp && !saved.matches(options.document, options.defaultPath, answer.filePath, stamp)) {
        const response = await native.showMessageBox(win, {
          buttons: ['Cancel', 'Replace'],
          cancelId: 0,
          defaultId: 0,
          message: 'Replace the current contents of ' + answer.filePath + '?',
        });
        if (response.response !== 1) {
          return { canceled: true };
        }
      }
      return { ...answer, stamp };
    }
    const chosenFolder = mode === 'folder' ? selection.file : path.dirname(selection.file);
    recent.set(key, chosenFolder);
    await bookmarks
      .visit(
        chosenFolder,
        mode === 'open' && selection.file.endsWith('.shipwright.json') ? selection.file : null,
      )
      .catch((error) => console.warn('History unavailable', error));
    return {
      canceled: false,
      filePaths: [selection.file],
      filePath: selection.file,
      stamp: selection.stamp,
    };
  }
  ipcMain.handle('explore-action', async (event, token, op, value) => {
    check(event);
    const state = active;
    if (!state || token !== state.token) {
      return;
    }
    if (op === 'cancel') {
      finish(state, null);
      return;
    }
    if (state.review) {
      if (op === 'review') {
        finish(state, value);
      }
      return;
    }
    if (op === 'native') {
      finish(state, { native: true });
      return;
    }
    try {
      const current = state.folder;
      if (op === 'favorite') {
        return await bookmarks.toggle(current);
      }
      if (op === 'forget') {
        return await bookmarks.forget(value);
      }
      if (op === 'clearRecent') {
        recent.clear();
        return await bookmarks.clear();
      }
      const child = () => path.join(current, leaf(value));
      const allowed = async (file) => {
        if (testRoot && path.relative(testRoot, file).startsWith('..')) {
          throw Error('Outside test folder');
        }
        const info = await fs.lstat(file);
        if (info.isSymbolicLink()) {
          throw Error('Use the system dialog for linked locations.');
        }
        return info;
      };
      if (op === 'select' || op === 'replace') {
        if (state.options.title === 'Open project' && /\.(skin|variant)$/i.test(value)) {
          throw Error('Inspection only. Use ShipData for associated files.');
        }
        if (state.mode === 'folder') {
          if (!(await allowed(current)).isDirectory()) {
            throw Error('Folder unavailable.');
          }
          finish(state, { file: current });
          return;
        }
        const file = child();
        if (state.mode === 'save') {
          const suffix =
            ['.shipwright.json', '.assembly.json'].find((ext) =>
              state.options.defaultPath.endsWith(ext),
            ) || path.extname(state.options.defaultPath);
          if (!file.toLowerCase().endsWith(suffix)) {
            throw Error('Keep the ' + suffix + ' extension.');
          }
          const stamp = await inspect(file);
          if (stamp && state.options.defaultPath.endsWith('.assembly.json')) {
            throw Error('Assemblies are saved as new copies. Choose another name.');
          }
          if (
            stamp &&
            !saved.matches(state.options.document, state.options.defaultPath, file, stamp) &&
            (op !== 'replace' || state.confirm?.file !== file)
          ) {
            state.confirm = { file, stamp };
            return { confirm: true };
          }
          if (state.confirm?.file === file && stamp !== state.confirm.stamp) {
            state.confirm = null;
            throw Error('Destination changed. Review it again.');
          }
          finish(state, { file, stamp });
          return;
        }
        if (
          state.options.title === 'Open project' &&
          file.toLowerCase().endsWith('.assembly.json')
        ) {
          throw Error('Use Ship assembly to open this file.');
        }
        if (!state.ext(file) || !(await allowed(file)).isFile()) {
          throw Error('Select a matching file.');
        }
        finish(state, { file });
        return;
      }
      if (op === 'metadata') {
        return await require('./picker-info.cjs').info(current, value, leaf);
      }
      state.confirm = null;
      if (op === 'preview' || op === 'thumbnail') {
        const file = op === 'thumbnail' ? path.join(current, leaf(value?.name)) : child();
        if (!state.ext(file) || !(await allowed(file)).isFile()) {
          throw Error('Select a file.');
        }
        const previewer = require('./picker-preview.cjs');
        return await previewer.preview(file, op === 'thumbnail' ? value : null, state.details);
      }
      if (op === 'inspectRecovery' || op === 'restoreCopy') {
        if (state.options.title !== 'Open project') {
          throw Error('Use Open project.');
        }
        const copying = op === 'restoreCopy';
        const folder = copying ? value.folder : value;
        if (!state.candidates?.includes(folder) || (copying && !value.key)) {
          throw Error('Review the folder again.');
        }
        return await require('./picker-recovery.cjs').inspect(
          current,
          folder,
          copying ? value.key : null,
        );
      }
      let next = current;
      if (op === 'recentFile') {
        if (!(await bookmarks.load()).files.includes(value) || !(await allowed(value)).isFile()) {
          throw Error('Recent file unavailable.');
        }
        next = path.dirname(value);
      }
      if (op === 'address') {
        if (typeof value !== 'string' || !path.isAbsolute(value) || value.includes('\0')) {
          throw Error('Enter a full folder path.');
        }
        next = path.resolve(value);
      }
      if (op === 'place' && Object.hasOwn(state.places, value)) {
        next = state.places[value];
      }
      if (op === 'child') {
        next = child();
      }
      if (op === 'up') {
        next = path.dirname(current);
      }
      if (op === 'mkdir') {
        next = child();
        await fs.mkdir(next);
      }
      const step = op === 'back' ? -1 : op === 'forward' ? 1 : 0;
      if (step) {
        next = state.history[state.cursor + step] || current;
      }
      if (!(await allowed(next)).isDirectory()) {
        throw Error('Folder unavailable.');
      }
      const rows = await require('./picker-scan.cjs').scan(next, state, () => state === active);
      if (!rows || state !== active) {
        return;
      }
      state.candidates = [];
      if (state.options.title === 'Open project') {
        for (const [name, dir] of rows) {
          if (
            dir &&
            name.startsWith('Shipwright recovery ') &&
            (await require('./picker-recovery.cjs')
              .candidate(next, name)
              .catch(() => null))
          ) {
            state.candidates.push(name);
          }
        }
      }
      if (next !== current) {
        if (step) {
          state.cursor += step;
        } else {
          state.history.splice(++state.cursor, Infinity, next);
        }
        state.details.clear();
        state.folder = next;
      }
      return {
        folder: next,
        candidates: state.candidates,
        bookmarks: await bookmarks.load(),
        highlight: op === 'recentFile' ? path.basename(value) : null,
        crumbs: breadcrumbs(next, testRoot),
        rows,
        back: state.cursor > 0,
        forward: state.cursor + 1 < state.history.length,
      };
    } catch (error) {
      return { error: error.message };
    }
  });
  ipcMain.handle('explore-read', async (event, kind) => {
    check(event);
    const selection = {
      '.png': ['Import PNG', 'png'],
      '.ship': ['Import layout', 'ship'],
      '.json': ['Open project', 'json'],
      assembly: ['Open assembly or section', 'json', 'shipwright'],
    }[kind];
    if (!Array.isArray(selection)) {
      throw Error('Unknown import');
    }
    const [title, ...extensions] = selection;
    const { filePaths, canceled } = await choose(
      { title, filters: [{ name: title, extensions }], properties: ['openFile'] },
      'open',
    );
    if (canceled) {
      return null;
    }
    const file = filePaths[0];
    const bytes = await boundedRead(file, kind === 'assembly' ? 50000000 : 40000000);
    if (kind === '.ship') {
      const hull = require('./ship-format.cjs').parseShip(bytes.toString('utf8'));
      return { name: path.basename(file), bytes: Buffer.from(JSON.stringify(hull)) };
    }
    return { name: path.basename(file), bytes };
  });
  return {
    review,
    record: (document, name, file, text) => saved.record(document, name, file, text, inspect),
    showOpenDialog: (_, options) =>
      choose(options, options.properties.includes('openDirectory') ? 'folder' : 'open'),
    showSaveDialog: (_, options) => choose(options, 'save'),
  };
}
module.exports = { install, leaf };

const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const code = fs.readFileSync(path.resolve(__dirname, '..', 'main.cjs'), 'utf8');
function simulate(label, workArea, mode) {
  const events = {},
    calls = [],
    handlers = {};
  let win, initial;
  class BrowserWindow {
    webContents = { mainFrame: {}, send() {}, setWindowOpenHandler() {}, on() {}, once() {} };
    constructor(opts) {
      win = this;
      this.opts = opts;
      this.bounds = initial = { x: workArea.x + 40, y: workArea.y + 40, width: 1220, height: 800 };
    }
    on() {}
    setMenuBarVisibility() {}
    loadFile() {}
    isDestroyed() {
      return false;
    }
    isMaximized() {
      return mode === 'maximized';
    }
    isFullScreen() {
      return mode === 'fullscreen';
    }
    setFullScreen(value) {
      assert.equal(value, false);
      calls.push('exit fullscreen');
    }
    unmaximize() {
      calls.push('restore');
    }
    setMinimumSize(w, h) {
      this.opts.minWidth = w;
      this.opts.minHeight = h;
    }
    getBounds() {
      return this.bounds;
    }
    setBounds(rect) {
      calls.push('place');
      this.bounds = {
        ...rect,
        width: Math.max(this.opts.minWidth, rect.width),
        height: Math.max(this.opts.minHeight, rect.height),
      };
    }
  }
  const app = {
    setName() {},
    getPath() {
      return 'dummy';
    },
    setPath() {},
    getVersion() {
      return 'study';
    },
    on(n, cb) {
      events[n] = cb;
    },
    requestSingleInstanceLock() {
      return true;
    },
    whenReady() {
      return { then: (f) => f() };
    },
  };
  const electron = {
    BrowserWindow,
    app,
    ipcMain: {
      handle(n, f) {
        handlers[n] = f;
      },
      on() {},
    },
    screen: {
      getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 }, scaleFactor: 1 }),
      getDisplayMatching(b) {
        assert.deepEqual(b, initial);
        return { workArea };
      },
    },
  };
  const sources = {
    'node:path': path,
    electron,
    './save-service.cjs': {},
    './native/location-service.cjs': { createLocationStore() {} },
    './native/import-ipc.cjs': { registerImportHandlers() {} },
    './native/workspace-service.cjs': { createWorkspaceStore() {} },
  };
  vm.runInNewContext(code, {
    require: (n) => {
      assert.ok(n in sources, n);
      return sources[n];
    },
    process: { env: {}, argv: [] },
    __dirname,
    console,
  });
  const ok = handlers['reset-window']({
    sender: win.webContents,
    senderFrame: win.webContents.mainFrame,
  });
  const { x, y, width, height } = win.getBounds();
  const a = workArea;
  const fits = x >= a.x && y >= a.y && x + width <= a.x + a.width && y + height <= a.y + a.height;
  const centered =
    Math.abs(x + width / 2 - a.x - a.width / 2) <= 1 &&
    Math.abs(y + height / 2 - a.y - a.height / 2) <= 1;
  {
    assert.ok(fits && centered && ok, label);
  }
  if (mode === 'maximized') {
    assert.deepEqual(calls, ['restore', 'place']);
  }
  if (mode === 'fullscreen') {
    assert.deepEqual(calls, ['exit fullscreen', 'place']);
  }
  return { label, workArea, mode, calls, actual: win.getBounds(), ok, fits, centered };
}
const results = [
  ['left', -1920, 0, 1920, 1040, 'normal'],
  ['right', 2560, 48, 1536, 816, 'normal'],
  ['above', 125, -1200, 1920, 1160, 'maximized'],
  ['portrait', -1080, -200, 1080, 1872, 'fullscreen'],
  ['odd', -1399, 125, 1333, 783, 'normal'],
  ['minimum', 1600, 0, 1080, 720, 'normal'],
  ['short', 2560, 0, 1280, 700, 'normal'],
  ['narrow', -960, 0, 960, 1040, 'normal'],
].map(([n, x, y, width, height, m]) => simulate(n, { x, y, width, height }, m));
fs.writeFileSync(path.join(process.env.LAB_FIELD, 'origins.json'), JSON.stringify(results, null, 2));
console.table(results.map(({ label, ok, fits, centered }) => ({ label, ok, fits, centered })));

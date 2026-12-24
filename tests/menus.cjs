const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { _electron } = require('playwright');
const { fileAction } = require('./studio-test-helpers.cjs');
const root = path.resolve(__dirname, '..');
const out = path.resolve(
  process.env.MENU_VIEWS || path.join(root, 'test-results', 'menus-' + Date.now()),
);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(path.join(root, 'test-results'), { recursive: true });
const env = {
  ...process.env,
  SHIPWRIGHT_USER_DATA: fs.mkdtempSync(path.join(root, 'test-results/nav-')),
  SHIPWRIGHT_TEST_HIDDEN: '1',
  SHIPWRIGHT_LOCATION_CANDIDATES: '[]',
};
delete env.ELECTRON_RUN_AS_NODE;
(async () => {
  const app = await _electron.launch({
    executablePath: env.SHIPWRIGHT_EXECUTABLE,
    args: env.SHIPWRIGHT_EXECUTABLE ? [] : [root],
    env,
  });
  try {
    const p = await app.firstWindow(),
      q = (s) => p.locator(s),
      key = (k) => p.keyboard.press(k);
    p.setDefaultTimeout(7500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e)));
    const shot = async (n) => {
      await p.screenshot({ path: path.join(out, n + '.png') });
      console.log(n);
    };
    async function size(w, h) {
      await app.evaluate(
        ({ BrowserWindow }, wh) => BrowserWindow.getAllWindows()[0].setContentSize(...wh),
        [w, h],
      );
      await p.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [w, h]);
    }
    const click = (s) => q(s).click(),
      esc = () => key('Escape');
    async function panel(selector, name) {
      const el = q(selector);
      await el.waitFor();
      const bounds = await el.evaluate((e) => {
        const r = e.getBoundingClientRect(),
          s = getComputedStyle(e);
        return [
          r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1,
          e.scrollWidth - e.clientWidth,
          s.backgroundColor,
        ];
      });
      console.log(name, bounds);
      await shot(name);
      assert.ok(bounds[0] && bounds[1] <= 1, name);
      assert.equal(bounds[2], 'rgb(21, 35, 49)');
    }
    await panel('#locationDialog', 'Oops');
    await click('#locationLater');
    await q('[data-mount-id="LE01"]').click();
    for (const width of [1440, 1080]) {
      await size(width, width === 1440 ? 960 : 720);
      for (const id of ['openMenu', 'moreMenu']) {
        await click('#' + id + ' summary');
        await key('Tab');
        await panel('#' + id + ' .file-menu-items', id + width);
        await esc();
        assert.equal(await q('#' + id + '[open]').count(), 0);
      }
      for (const state of ['normal', 'hover', 'focus']) {
        const styles = [];
        for (const id of ['compareScale', 'resetWorkspace']) {
          const el = q('#' + id);
          if (state === 'hover') {
            await el.hover();
          }
          if (state === 'focus') {
            await p.mouse.move(12, 10);
            await el.focus();
            await key('Shift');
          }
          styles.push(
            await el.evaluate((e) => {
              const s = getComputedStyle(e);
              return [
                'height',
                'padding',
                'font',
                'color',
                'backgroundColor',
                'border',
                'borderRadius',
                'outline',
              ].map((k) => s[k]);
            }),
          );
        }
        assert.deepEqual(styles[0], styles[1]);
      }
      await p.mouse.click(360, 22);
      await shot('Footer' + width);
    }
    await click('#compareScale');
    await q('#referenceClass').selectOption('FRIGATE');
    await panel('#comparisonDialog', 'Comparison');
    await click('#closeComparison');
    await fileAction(p, '#starsectorImport');
    await panel('#importDialog', 'Library');
    await click('#importClose');
    await click('#reviewExport');
    await q('#exportReviewScope').selectOption('all');
    await panel('#exportReviewDialog', 'Review');
    await click('#exportReviewClose');
    await fileAction(p, '#exportPackage');
    await panel('#packageDialog', 'Package');
    await esc();
    await click('#resetWorkspace');
    await panel('#resetDialog', 'Confirm');
    await esc();
    await key('Control+f');
    await panel('#actionDialog', 'Find');
    await esc();
    await size(1440, 960);
    await click('#helpAction');
    await panel('#helpDialog', 'Help');
    await esc();
    for (const id of ['#placementControls', '#layerControls', '#shipDetails']) {
      await click(id + ' summary');
      await q(id).evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await shot(id.slice(1));
      await click(id + ' summary');
    }
    for (const tool of ['weapons', 'engines', 'shield', 'bounds']) {
      await q('#editTool').selectOption(tool);
      await q('#canvas').click({ button: 'right', position: { x: 240, y: 160 } });
      await key('ArrowDown');
      await panel('#geometryMenu', tool);
      await esc();
    }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
    await panel('#closeDialog', 'Close');
    await click('#closeKeepEditing');
    assert.deepEqual(errors, []);
    console.log('PASS footer parity, menus and dialogs');
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

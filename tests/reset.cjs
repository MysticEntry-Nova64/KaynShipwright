const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { _electron } = require('playwright');
const root = path.resolve(__dirname, '..');
const out = path.resolve(
  process.env.RESET_VIEWS || path.join(root, 'test-results', 'reset-' + Date.now()),
);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(path.join(root, 'test-results'), { recursive: true });
const profile = fs.mkdtempSync(path.join(root, 'test-results/reset-'));
const game = path.join(profile, 'ExampleGame');
fs.mkdirSync(path.join(game, 'starsector-core', 'data', 'hulls'), { recursive: true });
const env = {
  ...process.env,
  SHIPWRIGHT_USER_DATA: profile,
  SHIPWRIGHT_TEST_HIDDEN: '1',
  SHIPWRIGHT_LOCATION_CANDIDATES: JSON.stringify([game]),
};
delete env.ELECTRON_RUN_AS_NODE;
(async () => {
  const errors = [];
  for (let run = 0; run < 5; run++) {
    const app = await _electron.launch({
      executablePath: env.SHIPWRIGHT_EXECUTABLE,
      args: env.SHIPWRIGHT_EXECUTABLE ? [] : [root],
      env,
    });
    try {
      const p = await app.firstWindow(),
        q = (s) => p.locator(s),
        key = (k) => p.keyboard.press(k);
      p.on('pageerror', (e) => errors.push(String(e)));
      p.setDefaultTimeout(9500);
      const shot = async (n) => {
        await p.screenshot({ path: path.join(out, n + '.png') });
        console.log(n);
      };
      const ready = () => q('#workspaceState').filter({ hasText: 'up to date' }).waitFor();
      const panels = async (a, b) => {
        assert.equal(await q('#toolsPanel').isVisible(), a);
        assert.equal(await q('#inspector').isVisible(), b);
        assert.equal(await q('#toolsToggle').getAttribute('aria-expanded'), String(a));
        assert.equal(await q('#inspectorToggle').getAttribute('aria-expanded'), String(b));
      };
      const bounds = () =>
        app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds());
      const left = q('#toolsToggle'),
        right = q('#inspectorToggle'),
        reset = q('#resetWorkspace');
      await q('[data-slot]').first().waitFor();
      await ready();
      assert.equal(await q('#layoutMode').count(), 0);
      assert.equal((await p.evaluate(() => window.desktop.starsectorLocation())).installation, game);
      assert.ok(await reset.isVisible());
      console.log('Launch', run, await bounds());
      if (run === 0) {
        await panels(true, true);
        await p.evaluate(() => localStorage.setItem('unrelated', 'keep'));
        await left.click();
      } else if (run === 1) {
        await panels(false, true);
        await left.click();
        await right.click();
      } else if (run === 2) {
        await panels(true, false);
        await left.click();
      } else if (run === 3) {
        await panels(false, false);
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].setBounds({ x: 36, y: 44, width: 1130, height: 752 }),
        );
        const original = await bounds();
        await shot('Hidden');
        await reset.click();
        assert.ok(await q('#resetCancel:focus').isVisible());
        await shot('Confirm');
        await key('Escape');
        await panels(false, false);
        assert.deepEqual(await bounds(), original);
        await reset.click();
        await q('#resetCancel').click();
        await panels(false, false);
        await left.click();
        await right.click();
        await q('[data-mount-id="ME01"]').click();
        await q('#arc').fill('90');
        await q('#arc').press('Tab');
        await q('#mountSearch').fill('ME01');
        await q('#layerControls summary').click();
        await q('#showLabels').check();
        await q('#zoomIn').click();
        await left.click();
        await right.click();
        await ready();
        await key('Control+f');
        await q('#actionQuery').fill('reset');
        assert.equal(await q('#actions button').count(), 1);
        await shot('Find');
        await key('Enter');
        await q('#resetDialog').waitFor();
        await key('Control+z');
        assert.equal(await q('#arc').inputValue(), '90');
        await q('#resetApply').click();
        await q('#resetNotice').waitFor();
        console.log(await q('#resetResult').textContent(), await bounds());
        await shot('Restored');
        assert.equal(await q('#resetNotice[data-warning]').count(), 0);
        await panels(true, true);
        assert.equal(await q('#arc').inputValue(), '90');
        assert.equal(await q('#slotId').inputValue(), 'ME01');
        assert.equal(await q('#mountSearch').inputValue(), '');
        assert.equal(await q('#showLabels').isChecked(), false);
        assert.equal(await q('#layerControls').getAttribute('open'), null);
        assert.equal(await q('#zoomLabel').innerText(), '100%');
        const actual = await bounds();
        const area = await app.evaluate(
          ({ screen, BrowserWindow }) =>
            screen.getDisplayMatching(BrowserWindow.getAllWindows()[0].getBounds()).workArea,
        );
        assert.equal(actual.width, Math.min(area.width, 1440));
        assert.equal(actual.height, Math.min(area.height, 960));
        assert.ok(Math.abs(actual.x + actual.width / 2 - area.x - area.width / 2) < 2);
        assert.ok(Math.abs(actual.y + actual.height / 2 - area.y - area.height / 2) < 2);
        await q('#resetDismiss').click();
        await q('#undo').click();
        assert.equal(await q('#arc').inputValue(), '240');
        await q('#redo').click();
        assert.equal(await q('#arc').inputValue(), '90');
        await ready();
      } else {
        await panels(true, true);
        assert.equal(await q('#arc').inputValue(), '90');
        assert.match(await q('#projectFileState').textContent(), /Unsaved/);
        assert.equal(await p.evaluate(() => localStorage.getItem('unrelated')), 'keep');
        await shot('Restart');
        const b = await reset.boundingBox();
        assert.ok(
          await p.evaluate(
            (b) => innerWidth - b.x - b.width <= 16 && innerHeight - b.y - b.height <= 10,
            b,
          ),
        );
        await left.click();
        await right.click();
        await reset.click();
        await q('#resetApply').click();
        await q('#resetNotice').waitFor();
        await panels(true, true);
        assert.equal(await q('#resetNotice[data-warning]').count(), 0);
      }
      await app.evaluate(({ session }) => session.defaultSession.flushStorageData());
    } finally {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
      await app.close();
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS all four visibility states, cancel, both reset paths, bounds, history and restart');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

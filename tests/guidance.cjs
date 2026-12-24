const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { _electron } = require('playwright');
const { fileAction } = require('./studio-test-helpers.cjs');
const root = path.resolve(__dirname, '..');
const out = path.resolve(
  process.env.HARBOR_SHOTS || path.join(root, 'test-results', 'guidance-' + Date.now()),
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
  const errors = [],
    project = path.join(env.SHIPWRIGHT_USER_DATA, 'sample.shipwright.json');
  for (let n = 0; n < 3; n++) {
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
      p.setDefaultTimeout(15000);
      const shot = async (n) => {
        await p.screenshot({ path: path.join(out, n + '.png') });
        console.log(n);
      };
      const ready = () => q('#workspaceState').filter({ hasText: 'up to date' }).waitFor();
      await q('#locationLater').waitFor();
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setContentSize(1280, 840),
      );
      await p.waitForFunction(() => innerWidth === 1280 && innerHeight === 840);
      if (!n) {
        await q('#locationAssistant').evaluate((i) => i.decode());
        await shot('Welcome');
      }
      await q('#locationLater').click();
      await q('[data-slot]').first().waitFor();
      await ready();
      const tab = q('#droppedDesigns button.active');
      if (n === 2) {
        assert.doesNotMatch(await tab.innerText(), /Example/);
        await fileAction(p, '#projectOpen');
        await q('#fileInput').setInputFiles(project);
        await p.waitForFunction(() => document.querySelectorAll('#droppedDesigns button').length === 2);
        assert.doesNotMatch(await tab.innerText(), /Example/);
        break;
      }
      assert.match(await tab.innerText(), /Verdant · DESTROYER · Example/);
      if (n === 1) {
        await app.evaluate(
          ({ dialog }, f) => (dialog.showSaveDialog = async () => ({ canceled: false, filePath: f })),
          project,
        );
        await q('#save').click();
        await p.waitForFunction(
          () => !document.querySelector('#droppedDesigns button.active').textContent.includes('Example'),
        );
        await ready();
        assert.ok(!('example' in JSON.parse(fs.readFileSync(project, 'utf8'))));
        continue;
      }
      const tip = q('#guidance');
      await p.mouse.move(5, 5);
      await shot('Editor');
      await q('#findAction').hover();
      await p.waitForTimeout(200);
      assert.ok(!(await tip.isVisible()));
      await tip.waitFor();
      assert.match(await tip.innerText(), /Ctrl \+ F/);
      await key('Escape');
      assert.ok(!(await tip.isVisible()));
      await q('#helpAction').click();
      await q('#helpDialog').waitFor();
      await shot('Help');
      await key('Escape');
      assert.ok(await q('#helpAction:focus').isVisible());
      await q('#toolsToggle').click();
      await q('#inspectorToggle').click();
      await p.mouse.move(5, 5);
      await shot('Clear');
      const search = async (term) => {
        await key('Control+f');
        await q('#actionQuery').fill(term);
        await key('Enter');
      };
      await search('tool help');
      await q('#helpDialog').waitFor();
      await key('Escape');
      assert.ok(!(await q('#toolsPanel').isVisible()) && !(await q('#inspector').isVisible()));
      await search('change ship name');
      await q('#name:focus').waitFor();
      await search('make ship bigger');
      await q('#scale:focus').waitFor();
      await search('change image');
      await q('#spritePath:focus').waitFor();
      await search('something is wrong');
      await q('#inspector:focus').waitFor();
      await search('start over');
      await q('#resetDialog').waitFor();
      await key('Escape');
      await search('ship folder');
      await q('#importDialog').waitFor();
      await key('Escape');
      await search('hide grid');
      await q('#showGrid:focus').waitFor();
      await key('Space');
      assert.equal(await q('#viewport').evaluate((e) => getComputedStyle(e).backgroundImage), 'none');
      await key('Space');
      assert.notEqual(await q('#viewport').evaluate((e) => getComputedStyle(e).backgroundImage), 'none');
      await key('Control+f');
      await q('#actionQuery').fill('hull id');
      await shot('Search');
      await key('Enter');
      await q('#hullId:focus').waitFor();
      await shot('Located');
      await q('label:has(#hullId)').hover({ position: { x: 12, y: 6 } });
      await tip.waitFor();
      assert.match(await tip.innerText(), /unique identifier/);
      await p.waitForTimeout(1200);
      assert.ok(await tip.isVisible());
      assert.ok((await tip.boundingBox()).width <= 270);
      assert.ok((await tip.boundingBox()).x >= (await q('#toolsPanel').boundingBox()).width);
      await shot('Tip');
      await key('Escape');
      assert.ok(!(await tip.isVisible()));
      await key('Shift+Tab');
      await tip.waitFor();
      assert.match(await tip.innerText(), /ship name|design tab/);
      await key('Escape');
      await ready();
      console.log('PASS Help, destinations, tooltip delay, focus, grid and hidden panels');
    } finally {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
      await app.close();
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS example recovery, save and file reopen');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

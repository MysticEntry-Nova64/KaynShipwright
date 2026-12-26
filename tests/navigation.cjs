const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { _electron } = require('playwright');
const { fileAction } = require('./studio-test-helpers.cjs');
const root = path.resolve(__dirname, '..');
const out = path.resolve(
  process.env.NAV_VIEWS || path.join(root, 'test-results', 'navigation-' + Date.now()),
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
    const box = () =>
      p.evaluate(() => {
        const b = document.querySelector('#canvas image').getBoundingClientRect();
        return [b.x, b.y, b.width, document.querySelector('#canvas').clientWidth];
      });
    const enter = async (text, shotName) => {
      await key('Control+f');
      await q('#actionQuery').fill(text);
      if (shotName) {
        await shot(shotName);
      }
      await key('Enter');
    };
    const focus = async (id) => {
      assert.equal(await p.evaluate(() => document.activeElement.id), id);
      assert.ok(await q('#' + id + '.located').isVisible());
    };
    const ready = () => q('#workspaceState').filter({ hasText: 'up to date' }).waitFor();
    const edit = async (id, value) => {
      await q('#' + id).fill(value);
      await q('#' + id).press('Tab');
    };
    await q('#locationLater').click();
    await size(1440, 960);
    await q('[data-mount-id="LE01"]').click();
    await ready();
    const left = q('#toolsToggle'),
      right = q('#inspectorToggle');
    const a = await box();
    await shot('Studio');
    await right.click();
    await shot('Tools');
    await left.click();
    const b = await box();
    await shot('Clear');
    console.log({ a, b });
    assert.equal(b[3], 1440);
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(a[i] - b[i]) < 0.2);
    }
    await right.click();
    await shot('Properties');
    await left.focus();
    await key('Space');
    assert.ok(await q('#toolsPanel').isVisible());
    await key('Enter');
    assert.equal(await q('#toolsPanel').isVisible(), false);
    await right.click();
    await enter('me01', 'Search');
    await focus('slotId');
    assert.equal(await q('#slotId').inputValue(), 'ME01');
    assert.equal(await q('#toolsPanel').isVisible(), false);
    await shot('Located');
    await enter('thrusters');
    assert.equal(await q('#focusTool').inputValue(), 'engines');
    await p.locator('#canvas').click({ button: 'right', position: { x: 240, y: 160 } });
    await shot('Menu');
    await q('#geometryMenu [data-tool=weapons]').click();
    assert.equal(await q('#focusTool').inputValue(), 'weapons');
    await enter('LE01');
    await edit('forward', '600');
    await ready();
    await shot('Warning');
    await q('#checks .warning').click();
    await focus('slotId');
    await q('#undo').click();
    await enter('Hull ID', 'FindField');
    await focus('hullId');
    await shot('Field');
    await edit('name', 'Verdant draft');
    await edit('hullId', 'bad id');
    await q('#workspaceState[data-failed]').waitFor();
    await left.click();
    await shot('Issue');
    await q('#checks button.error').click();
    await focus('hullId');
    await left.click();
    await right.click();
    await fileAction(p, '#example');
    await q('[data-drop-index="1"].active').waitFor();
    assert.equal(await q('#errorCount').isVisible(), false);
    await q('#reviewExport').click();
    assert.ok(await q('#exportReviewContinue').isEnabled());
    await q('#exportReviewScope [value=all]').click();
    assert.match(await q('#exportReviewContinue').innerText(), /Resolve errors/);
    assert.match(await q('#exportReviewNext').innerText(), /Choose a problem/);
    await shot('All');
    await q('#exportReviewChecks button').click();
    await focus('hullId');
    assert.ok(await q('[data-drop-index="0"].active').isVisible());
    assert.equal(await q('#hullId').inputValue(), 'bad id');
    assert.equal(await q('#inspector').isVisible(), false);
    await shot('Return');
    await edit('hullId', 'verdant_draft');
    await ready();
    assert.equal(await q('#workspaceState').getAttribute('data-failed'), null);
    assert.equal(await q('#errorCount').isVisible(), false);
    assert.match(await q('#projectFileState').innerText(), /Unsaved/);
    await shot('Recovered');
    await size(1080, 720);
    await enter('sprite path');
    await focus('spritePath');
    const field = await q('#spritePath').boundingBox();
    assert.ok(field.y + field.height <= 714);
    await shot('Compact');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await enter('hull id');
    await focus('hullId');
    await shot('Contrast');
    assert.deepEqual(errors, []);
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

const { _electron } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs/promises'),
  path = require('node:path');
const { fileAction } = require('./studio-test-helpers.cjs');
(async () => {
  const root = path.resolve(__dirname, '..'),
    out = process.env.SHIPWRIGHT_STUDIO_OUTPUT || path.join(root, 'test-results/studio'),
    profile = path.join(out, 'profile-' + Date.now());
  await fs.mkdir(out, { recursive: true });
  const env = { ...process.env, SHIPWRIGHT_USER_DATA: profile };
  delete env.ELECTRON_RUN_AS_NODE;
  let app, page;
  const errors = [],
    checks = [];
  async function launch() {
    app = await _electron.launch(
      process.env.SHIPWRIGHT_EXECUTABLE
        ? { executablePath: process.env.SHIPWRIGHT_EXECUTABLE, args: [], env }
        : { args: [root], env },
    );
    page = await app.firstWindow();
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.waitForFunction(() => document.getElementById('count')?.textContent === '23');
    if (await page.locator('#locationDialog').isVisible()) {
      await page.locator('#locationLater').click();
    }
  }
  async function close() {
    if (app) {
      await app.evaluate(({ app }) => app.exit(0));
      await app.close();
      app = null;
    }
  }
  try {
    await launch();
    assert.equal(await page.locator('#toolsPanel').isVisible(), true);
    assert.equal(await page.locator('#objectBrowser').isVisible(), true);
    assert.equal(await page.locator('#shipDetails').getAttribute('open'), null);
    assert.equal(await page.locator('#showLabels').isChecked(), false);
    const unique = await page.locator('[id]').evaluateAll((xs) => {
      const ids = xs.map((x) => x.id);
      return ids.length === new Set(ids).size;
    });
    assert.equal(unique, true);
    checks.push(
      'fresh profile defaults to Studio, ship details collapsed, all-label layer off, unique control IDs',
    );
    await page.locator('#mountSearch').fill('ME01');
    assert.equal(await page.locator('#mountList button:visible').count(), 1);
    await page.locator('#mountList button:visible').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#slotId').inputValue(), 'ME01');
    assert.equal(await page.locator('#properties').isVisible(), true);
    assert.equal(await page.locator('#canvas [data-slot="ME01"] text').textContent(), 'ME01');
    assert.equal(await page.locator('#canvas [data-slot="ME02"] text').count(), 0);
    checks.push(
      'search finds actual mount; keyboard Enter selects it; selected-only labeling reflects selection',
    );
    await page.locator('#mountSearch').fill('does-not-exist');
    assert.equal(await page.locator('#mountSearchEmpty').isVisible(), true);
    await page.locator('#mountSearch').fill('');
    await page.locator('#arc').fill('90');
    await page.locator('#arc').press('Tab');
    assert.equal(await page.locator('#arc').inputValue(), '90');
    assert.match(await page.locator('#projectFileState').textContent(), /Unsaved changes/);
    await page.locator('#undo').click();
    assert.equal(await page.locator('#arc').inputValue(), '240');
    await page.locator('#redo').click();
    assert.equal(await page.locator('#arc').inputValue(), '90');
    await page.locator('#zoomIn').click();
    const zoom = await page.locator('#zoomLabel').textContent();
    if (await page.locator('#toolsPanel').isVisible()) {
      await page.locator('#toolsToggle').click();
    }
    assert.equal(await page.locator('.object-sidebar').isVisible(), false);
    assert.equal(await page.locator('#focusMount').isVisible(), true);
    assert.equal(await page.locator('#slotId').inputValue(), 'ME01');
    assert.equal(await page.locator('#arc').inputValue(), '90');
    assert.equal(await page.locator('#zoomLabel').textContent(), zoom);
    const focusBounds = await page.evaluate(() => ({
      canvas: document.getElementById('viewport').getBoundingClientRect().width,
      inspector: document.querySelector('.inspector').getBoundingClientRect().width,
    }));
    assert.ok(focusBounds.canvas > 700, 'Canvas focus reclaims sidebar space');
    assert.ok(focusBounds.inspector <= 300, 'inspector retains compact width');
    await page.locator('#focusMount').selectOption('ME02');
    assert.equal(await page.locator('#slotId').inputValue(), 'ME02');
    await page.locator('#focusTool').selectOption('engines');
    assert.equal(await page.locator('#editTool').inputValue(), 'engines');
    assert.equal(await page.locator('#geometryInspector').isVisible(), true);
    assert.equal(await page.locator('#focusMount').isVisible(), false);
    await page.locator('#focusTool').selectOption('weapons');
    checks.push(
      'edit/undo/redo survives layout switch; focus picker and all tool modes use original editor state; focus canvas grows and inspector stays compact',
    );
    if (!(await page.locator('#toolsPanel').isVisible())) {
      await page.locator('#toolsToggle').click();
    }
    await page.setViewportSize({ width: 1080, height: 720 });
    await page.locator('#mountList button').filter({ hasText: 'ME01' }).click();
    const bounds = await page.evaluate(() => {
      const q = (s) => document.querySelector(s).getBoundingClientRect();
      return {
        arc: q('#arc').bottom,
        viewport: innerHeight,
        canvas: q('#viewport').width,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    assert.ok(bounds.arc < bounds.viewport, 'aim/arc controls stay visible at minimum window');
    assert.ok(bounds.canvas >= 300);
    assert.equal(bounds.overflow, false);
    await page.screenshot({ path: path.join(out, 'studio-minimum.png') });
    checks.push(
      '1080x720 Studio: selected arc visible, canvas at least300px, no horizontal page overflow',
    );
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.locator('#reviewExport').click();
    await page.locator('#exportReviewDialog').waitFor();
    assert.match(await page.locator('#exportReviewSummary').textContent(), /23 weapon mounts/);
    await page.locator('#exportReviewFormat').selectOption('ship');
    const ship = path.join(out, 'review-export.ship');
    await app.evaluate(
      ({ dialog }, filePath) => (dialog.showSaveDialog = async () => ({ canceled: false, filePath })),
      ship,
    );
    await page.locator('#exportReviewContinue').click();
    await page.locator('#status').filter({ hasText: 'Layout exported' }).waitFor();
    const exported = JSON.parse(await fs.readFile(ship, 'utf8'));
    assert.equal(exported.weaponSlots.find((x) => x.id === 'ME01').arc, 90);
    assert.equal(exported.weaponSlots.length, 23);
    assert.match(await page.locator('#projectFileState').textContent(), /Unsaved changes/);
    checks.push(
      'review path exports actual edited .ship with all mounts; export does not mark project saved',
    );
    const saved = path.join(out, 'saved.shipwright.json');
    await app.evaluate(
      ({ dialog }, filePath) => (dialog.showSaveDialog = async () => ({ canceled: false, filePath })),
      saved,
    );
    await page.locator('#save').click();
    await page.locator('#status').filter({ hasText: 'Project saved' }).waitFor();
    assert.equal(
      JSON.parse(await fs.readFile(saved, 'utf8')).hull.weaponSlots.find((x) => x.id === 'ME01').arc,
      90,
    );
    assert.match(await page.locator('#projectFileState').textContent(), /No new edits/);
    await page.locator('#openMenu summary').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#openMenu').getAttribute('open'), null);
    await page.screenshot({ path: path.join(out, 'studio.png') });
    if (await page.locator('#toolsPanel').isVisible()) {
      await page.locator('#toolsToggle').click();
    }
    await page.screenshot({ path: path.join(out, 'canvas-focus.png') });
    await page.locator('#workspaceState').filter({ hasText: 'up to date' }).waitFor();
    await close();
    await launch();
    assert.equal(await page.locator('#toolsPanel').isVisible(), false);
    assert.equal(await page.locator('#slotId').inputValue(), 'ME01');
    assert.equal(await page.locator('#arc').inputValue(), '90');
    if (!(await page.locator('#toolsPanel').isVisible())) {
      await page.locator('#toolsToggle').click();
    }
    checks.push(
      'save persists actual edit, Escape closes menus, fresh process restores focus preference and edited workspace',
    );
    await fileAction(page, '#projectOpen');
    await page.locator('#fileInput').setInputFiles(saved);
    await page.locator('#status').filter({ hasText: 'Loaded Verdant' }).waitFor();
    await page.locator('#mountList button').filter({ hasText: 'ME01' }).click();
    assert.equal(await page.locator('#arc').inputValue(), '90');
    checks.push('saved project reopens through grouped Open menu and retains edited mount data');
    assert.deepEqual(errors, []);
    await fs.writeFile(
      path.join(out, 'result.json'),
      JSON.stringify(
        { passed: true, checks, errors, packaged: !!process.env.SHIPWRIGHT_EXECUTABLE, profile, bounds },
        null,
        2,
      ),
    );
    console.log('PASS Studio ' + checks.length + ' checks: ' + out);
  } finally {
    await close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

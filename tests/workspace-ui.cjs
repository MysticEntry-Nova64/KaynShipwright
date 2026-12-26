const { fileAction, revealSettings } = require('./studio-test-helpers.cjs');
const electron =
    process.env.SHIPWRIGHT_TEST_HIDDEN === '1'
      ? require('./quality-isolation.cjs')
      : require('playwright')._electron,
  assert = require('node:assert/strict'),
  fs = require('node:fs/promises'),
  path = require('node:path');
(async () => {
  const root = path.resolve(__dirname, '..'),
    out = process.env.SHIPWRIGHT_WORKSPACE_OUTPUT || path.join(root, 'test-results/workspace'),
    profile = path.join(out, 'profile-' + Date.now());
  await fs.mkdir(out, { recursive: true });
  const env = { ...process.env, SHIPWRIGHT_USER_DATA: profile };
  delete env.ELECTRON_RUN_AS_NODE;
  const checks = [],
    errors = [];
  let app, page;
  const launch = async () => {
    app = await electron.launch(
      process.env.SHIPWRIGHT_EXECUTABLE
        ? { executablePath: process.env.SHIPWRIGHT_EXECUTABLE, args: [], env }
        : { args: [root], env },
    );
    page = await app.firstWindow();
    await revealSettings(page);
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.locator('#name').filter({ visible: true }).waitFor();
    await page.waitForFunction(() => document.getElementById('name').value.length > 0);
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBoxSync = () => 1;
      dialog.showMessageBox = async () => ({ response: 1 });
    });
  };
  const upload = async (name, p) => {
    await fileAction(page, '#projectOpen');
    await page
      .locator('#fileInput')
      .setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) });
    await page.waitForFunction(
      (name) => document.getElementById('name').value === name,
      p.hull.hullName,
    );
  };
  try {
    await launch();
    await page.locator('#count').filter({ hasText: '23' }).waitFor();
    const base = {
      version: 1,
      hull: JSON.parse(await fs.readFile(path.join(root, 'assets/verdant.ship'), 'utf8')),
      image:
        'data:image/png;base64,' +
        (await fs.readFile(path.join(root, 'assets/verdant.png'))).toString('base64'),
    };
    const existing = structuredClone(base);
    existing.hull.hullId = 'existing';
    existing.hull.hullName = 'Existing outline';
    const bounds = JSON.stringify(existing.hull.bounds);
    await upload('existing.json', existing);
    await page.locator('#name').fill('Existing edited');
    await page.locator('#name').press('Tab');
    await page.locator('#zoomIn').click();
    await page.locator('#editTool').selectOption('bounds');
    const fresh = structuredClone(base);
    fresh.hull.hullId = 'automatic';
    fresh.hull.hullName = 'Automatic outline';
    fresh.hull.bounds = [];
    await upload('automatic.json', fresh);
    await page.locator('#status').filter({ hasText: 'Automatic contour outline added' }).waitFor();
    await page.locator('#undo').click();
    await page.locator('#name').fill('Auto edited');
    await page.locator('#name').press('Tab');
    await page.locator('[data-drop-index="1"]').click();
    assert.equal(await page.locator('#name').inputValue(), 'Existing edited');
    assert.equal(await page.locator('#zoomLabel').textContent(), '125%');
    assert.equal(await page.locator('#editTool').inputValue(), 'bounds');
    await page.locator('#undo').click();
    assert.equal(await page.locator('#name').inputValue(), 'Existing outline');
    await page.locator('[data-drop-index="2"]').click();
    assert.equal(await page.locator('#name').inputValue(), 'Auto edited');
    await page.locator('#undo').click();
    assert.equal(await page.locator('#name').inputValue(), 'Automatic outline');
    await page.locator('[data-drop-index="1"]').click();
    await page.locator('#redo').click();
    assert.equal(await page.locator('#name').inputValue(), 'Existing edited');
    checks.push(
      'independent undo/redo and per-ship zoom/tool survive switches; generated outline is undoable and not reapplied by switching',
    );
    // Save belongs to the document/revision at click, even when switching while native dialog is pending.
    await app.evaluate(({ dialog }) => {
      dialog.showSaveDialog = () => new Promise((resolve) => (globalThis.__releaseSave = resolve));
    });
    await page.locator('#save').click();
    await page.locator('[data-drop-index="2"]').click();
    await page.locator('#name').fill('Unsaved recovered draft');
    await page.locator('#name').press('Tab');
    const single = path.join(out, 'existing.shipwright.json');
    await app.evaluate(
      (_e, filePath) => globalThis.__releaseSave({ canceled: false, filePath }),
      single,
    );
    await page.waitForFunction(() => !document.getElementById('save').disabled);
    assert.equal(JSON.stringify(JSON.parse(await fs.readFile(single, 'utf8')).hull.bounds), bounds);
    assert.match(await page.locator('[data-drop-index="2"]').textContent(), /\*/);
    checks.push(
      'existing collision outline exported byte-for-byte; late save belongs to original document and does not mark active draft saved',
    );
    await page.locator('#workspaceState').filter({ hasText: 'up to date' }).waitFor();
    await page.screenshot({ path: path.join(out, 'split-buttons-and-workspace.png') });
    const savedRecovery = JSON.parse(await fs.readFile(path.join(profile, 'workspace-v1.json'), 'utf8'));
    assert.equal(savedRecovery.documents.length, 3);
    assert.equal(savedRecovery.documents[2].project.hull.bounds.length, 0);
    assert.equal(savedRecovery.documents[2].dirty, true);
    await app.evaluate(({ app }) => app.exit(0));
    await app.close();
    await launch();
    await page.locator('#status').filter({ hasText: 'Restored 3 designs' }).waitFor();
    assert.equal(await page.locator('#name').inputValue(), 'Unsaved recovered draft');
    assert.equal(await page.locator('[data-drop-index]').count(), 3);
    assert.match(await page.locator('[data-drop-index="2"]').textContent(), /\*/);
    assert.equal(await page.locator('#undo').isDisabled(), true);
    assert.equal(await page.locator('#name').inputValue(), 'Unsaved recovered draft');
    checks.push(
      'fresh process restores 3 ships, active ship, unsaved draft and deliberate empty outline; undo intentionally starts fresh after reopening',
    );
    const batch = path.join(out, 'saved-all-' + Date.now());
    await fs.mkdir(batch, { recursive: true });
    await fs.mkdir(path.join(batch, 'automatic.shipwright.json'), { recursive: true });
    await app.evaluate(
      ({ dialog }, dir) => (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })),
      batch,
    );
    await fileAction(page, '#saveAll');
    await page.locator('#batchReport').filter({ hasText: '2 saved, 1 failed' }).waitFor();
    assert.match(await page.locator('[data-drop-index="2"]').textContent(), /\*/);
    await fs.rmdir(path.join(batch, 'automatic.shipwright.json'));
    await fileAction(page, '#saveAll');
    await page.locator('#batchReport').filter({ hasText: '3 saved, 0 failed' }).waitFor();
    assert.doesNotMatch(await page.locator('[data-drop-index="2"]').textContent(), /\*/);
    checks.push(
      'Save All uses one destination, publishes valid individual files, reports partial failure, preserves failed dirty flag and succeeds after fixing destination',
    );
    await page.locator('#name').fill('Export retains unsaved state');
    await page.locator('#name').press('Tab');
    await fileAction(page, '#exportAll');
    await page.locator('#packageConfirm').click();
    await page
      .locator('#batchReport')
      .filter({ hasText: '3 ships combined into one package, 0 failed' })
      .waitFor();
    assert.match(await page.locator('[data-drop-index="2"]').textContent(), /\*/);
    let dirs = (await fs.readdir(batch, { withFileTypes: true })).filter((d) => d.isDirectory());
    assert.equal(dirs.length, 1);
    for (const dir of dirs) {
      const manifest = JSON.parse(
        await fs.readFile(path.join(batch, dir.name, 'manifest.json'), 'utf8'),
      );
      assert.equal(manifest.gameVerified, false);
      assert.equal(manifest.toolVersion, require('../package.json').version);
      assert.equal(manifest.ships.length, 3);
    }
    checks.push(
      'Export All creates one inspectable design pack with 3 ships and does not clear unsaved work',
    );
    await fileAction(page, '#exportShipsAll');
    // The live report and disk content prove completion of the dispatched command.
    await page.locator('#exportReviewDialog').waitFor({ state: 'hidden' });
    await page.locator('#batchReport').filter({ hasText: '3 exported, 0 failed' }).waitFor();
    assert.equal(
      JSON.parse(await fs.readFile(path.join(batch, 'automatic.ship'), 'utf8')).hullName,
      'Export retains unsaved state',
    );
    checks.push('split .ship All exports all layouts');
    await page.locator('[data-drop-index="1"]').click();
    await page.locator('#hullId').fill('automatic');
    await page.locator('#hullId').press('Tab');
    await fileAction(page, '#saveAll');
    await page.locator('#status').filter({ hasText: 'Duplicate hull ID' }).waitFor();
    await page.locator('#undo').click();
    checks.push('duplicate IDs reject batch before publication');
    await page.locator('#workspaceState').filter({ hasText: 'up to date' }).waitFor();
    assert.deepEqual(errors, []);
    await page.screenshot({ path: path.join(out, 'final.png') });
    await fs.writeFile(
      path.join(out, 'result.json'),
      JSON.stringify(
        { passed: true, checks, errors, packaged: !!process.env.SHIPWRIGHT_EXECUTABLE },
        null,
        2,
      ),
    );
    console.log('PASS ' + checks.length + ' workspace/UI checks: ' + out);
  } finally {
    if (app) {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
      await app.close().catch(() => {});
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

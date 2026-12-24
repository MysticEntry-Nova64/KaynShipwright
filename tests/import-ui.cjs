const { fileAction, revealSettings } = require('./studio-test-helpers.cjs');
const electron =
  process.env.SHIPWRIGHT_TEST_HIDDEN === '1'
    ? require('./quality-isolation.cjs')
    : require('playwright')._electron;
const assert = require('node:assert/strict'),
  fs = require('node:fs/promises'),
  path = require('node:path'),
  crypto = require('node:crypto');
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
(async () => {
  const root = path.resolve(__dirname, '..'),
    out = await fs.mkdtemp(path.join(root, 'test-results/import-ui-')),
    userData = path.join(out, 'user-data');
  await fs.mkdir(userData);
  const game = path.join(out, 'Game'),
    core = path.join(game, 'starsector-core'),
    mod = path.join(game, 'mods/Example');
  const original = JSON.parse(await fs.readFile(path.join(root, 'assets/verdant.ship'), 'utf8')),
    image = await fs.readFile(path.join(root, 'assets/verdant.png'));
  const fixture = {
    ...structuredClone(original),
    hullId: 'fixture_ship',
    hullName: 'Fixture Ship',
    spriteName: 'graphics/custom/fixture.png',
    extraOriginal: { kept: true },
  };
  fixture.weaponSlots[0].type = 'SYSTEM';
  for (const dir of [core, mod]) {
    await fs.mkdir(path.join(dir, 'data/hulls'), { recursive: true });
    await fs.mkdir(path.join(dir, 'graphics/custom'), { recursive: true });
    await fs.writeFile(
      path.join(dir, 'data/hulls/fixture.ship'),
      '# local test fixture\n' + JSON.stringify(fixture).replace(/}$/, ',}'),
    );
    await fs.writeFile(path.join(dir, fixture.spriteName), image);
  }
  const manual = path.join(out, 'Manual/data/hulls/manual.ship');
  await fs.mkdir(path.dirname(manual), { recursive: true });
  await fs.writeFile(
    manual,
    JSON.stringify({ ...fixture, hullId: 'manual_ship', spriteName: 'graphics/custom/missing.png' }),
  );
  const bad = path.join(out, 'bad.ship');
  await fs.writeFile(bad, 'malformed');
  const badPng = path.join(out, 'bad.png');
  await fs.writeFile(badPng, Buffer.from('not a PNG'));
  const watched = [
    path.join(root, 'assets/verdant.ship'),
    path.join(root, 'assets/verdant.png'),
    path.join(core, 'data/hulls/fixture.ship'),
    path.join(mod, 'data/hulls/fixture.ship'),
    path.join(core, fixture.spriteName),
    path.join(mod, fixture.spriteName),
  ];
  const before = await Promise.all(
    watched.map(async (p) => ({ path: p, hash: hash(await fs.readFile(p)) })),
  );
  const env = { ...process.env, SHIPWRIGHT_USER_DATA: userData };
  delete env.ELECTRON_RUN_AS_NODE;
  let app,
    page,
    accept = true;
  const checks = [];
  async function launch() {
    app = await electron.launch(
      process.env.SHIPWRIGHT_EXECUTABLE
        ? { executablePath: process.env.SHIPWRIGHT_EXECUTABLE, args: [], env }
        : { args: [root], env },
    );
    page = await app.firstWindow();
    await revealSettings(page);
    page.setDefaultTimeout(10000);
    page.on('dialog', (d) => (accept ? d.accept() : d.dismiss()));
    await page.locator('[data-slot]').first().waitFor();
  }
  async function choices(files) {
    await app.evaluate(({ dialog }, files) => {
      global.importChoices = files;
      dialog.showOpenDialog = async () => {
        const file = global.importChoices.shift();
        return file ? { canceled: false, filePaths: [file] } : { canceled: true, filePaths: [] };
      };
    }, files);
  }
  const count = async () => page.locator('#importLibrary [data-library]').count();
  const waitStatus = async (text) => page.locator('#importStatus').filter({ hasText: text }).waitFor();
  async function exportHull() {
    const file = path.join(out, 'export.ship');
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ filePath: file, canceled: false });
    }, file);
    await fileAction(page, '#export');
    await page.locator('#status').filter({ hasText: 'Layout exported' }).waitFor();
    return JSON.parse(await fs.readFile(file, 'utf8'));
  }
  try {
    await launch();
    await fileAction(page, '#starsectorImport');
    assert.equal(await count(), 0);
    await choices([path.join(core, 'data/hulls/fixture.ship')]);
    await page.locator('#importChooseShip').click();
    await waitStatus('Added to your library');
    assert.equal(await count(), 1);
    assert.equal(await page.locator('#name').inputValue(), 'Verdant');
    checks.push('direct import resolves paired sprite and leaves active project unchanged');
    await choices([path.join(core, 'data/hulls/fixture.ship')]);
    await page.locator('#importChooseShip').click();
    await waitStatus('already in your library');
    assert.equal(await count(), 1);
    await choices([null]);
    await page.locator('#importChooseShip').click();
    await waitStatus('Import canceled');
    assert.equal(await count(), 1);
    await choices([manual, null]);
    await page.locator('#importChooseShip').click();
    await waitStatus('Import canceled');
    assert.equal(await count(), 1);
    await choices([bad]);
    await page.locator('#importChooseShip').click();
    await waitStatus(/SyntaxError/);
    assert.equal(await count(), 1);
    await choices([manual, badPng]);
    await page.locator('#importChooseShip').click();
    await waitStatus(/Invalid PNG/);
    assert.equal(await count(), 1);
    await choices([manual, path.join(core, fixture.spriteName)]);
    await page.locator('#importChooseShip').click();
    await waitStatus('Added to your library');
    assert.equal(await count(), 2);
    checks.push(
      'duplicate, canceled ship/sprite, malformed ship and invalid PNG preserve library; manual sprite fallback succeeds',
    );
    await choices([game]);
    await page.locator('#importChooseRoot').click();
    await waitStatus('Found 2');
    assert.equal(await page.locator('[data-source]').count(), 2);
    await page.locator('[data-source]').filter({ hasText: 'Example' }).click();
    await waitStatus('Ready to add');
    assert.equal(await page.locator('#importPreview').isVisible(), true);
    await page.locator('#importAdd').click();
    await waitStatus('Added to your library');
    assert.equal(await count(), 3);
    await page.locator('#importSearch').fill('no such ship');
    assert.equal(await page.locator('[data-source]').count(), 0);
    await page.locator('#importSearch').fill('Fixture');
    assert.equal(await page.locator('[data-source]').count(), 2);
    checks.push(
      'game/mod browser previews sprites, filters names and retains same hull IDs from separate mods',
    );
    await page.locator('#importClose').click();
    assert.deepEqual(await exportHull(), original);
    await page.locator('#name').fill('Unsaved work');
    await page.locator('#name').press('Tab');
    await fileAction(page, '#starsectorImport');
    // Workspace imports add a document rather than replacing the active unsaved draft.
    const draftCount = await page.locator('[data-drop-index]').count();
    accept = false;
    await page.locator('[data-library]').filter({ hasText: 'Example' }).click();
    await page.locator('#importDialog').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#name').inputValue(), 'Fixture Ship (copy)');
    assert.equal(await page.locator('[data-drop-index]').count(), draftCount + 1);
    await page.locator('[data-drop-index="0"]').click();
    assert.equal(await page.locator('#name').inputValue(), 'Unsaved work');
    accept = true;
    await fileAction(page, '#starsectorImport');
    await page.locator('#importCopyId').fill('../bad');
    await page.locator('[data-library]').filter({ hasText: 'Example' }).click();
    await waitStatus('Hull ID');
    assert.equal(await page.locator('#name').inputValue(), 'Unsaved work');
    await page.locator('#importCopyId').fill('my_fixture');
    await page.locator('#importCopyName').fill('My Fixture');
    await page.locator('[data-library]').filter({ hasText: 'Example' }).click();
    await page.locator('#importDialog').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#name').inputValue(), 'My Fixture');
    const exported = await exportHull();
    assert.deepEqual(exported, {
      ...fixture,
      hullId: 'my_fixture',
      hullName: 'My Fixture',
      spriteName: 'graphics/ships/my_fixture.png',
    });
    checks.push(
      'opening a library copy preserves the earlier unsaved workspace document; invalid copy ID rejected, editable derivative preserves unknown fields and SYSTEM slots',
    );
    const save = path.join(out, 'my_fixture.shipwright.json');
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ filePath: file, canceled: false });
    }, save);
    await page.locator('#save').click();
    await page.locator('#status').filter({ hasText: 'Project saved' }).waitFor();
    const saved = JSON.parse(await fs.readFile(save, 'utf8'));
    assert.equal(saved.image, 'data:image/png;base64,' + image.toString('base64'));
    await page.screenshot({ path: path.join(out, 'imported-editor.png') });
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    const detached = path.join(out, 'Game-detached');
    assert.equal(path.dirname(game), out);
    assert.equal(path.dirname(detached), out);
    await fs.rename(game, detached);
    await launch();
    await fileAction(page, '#starsectorImport');
    await page.locator('[data-library]').filter({ hasText: 'Example' }).waitFor();
    assert.equal(await count(), 3);
    await page.screenshot({ path: path.join(out, 'persisted-library.png') });
    await page.locator('[data-library]').filter({ hasText: 'Example' }).click();
    await page.locator('#importDialog').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#hullId').inputValue(), 'fixture_ship_copy');
    assert.equal((await exportHull()).extraOriginal.kept, true);
    checks.push(
      'library survives restart and detached source; original library entry remains unchanged after editing a copy',
    );
    // A pending open must not overwrite a newer document edit.
    await fileAction(page, '#starsectorImport');
    const libraryId = await page
      .locator('[data-library]')
      .filter({ hasText: 'Example' })
      .getAttribute('data-library');
    const entry = JSON.parse(
      await fs.readFile(path.join(userData, 'imported-ships', libraryId, 'entry.json'), 'utf8'),
    );
    await app.evaluate(({ ipcMain }, project) => {
      ipcMain.removeHandler('ship-library-get');
      ipcMain.handle(
        'ship-library-get',
        () =>
          new Promise((resolve) => {
            global.releaseLibrary = () => resolve(project);
          }),
      );
    }, entry.project);
    const unchangedName = await page.locator('#name').inputValue();
    await page.locator('[data-library]').filter({ hasText: 'Example' }).click();
    await page.locator('#importClose').click();
    await app.evaluate(() => global.releaseLibrary());
    await page.waitForFunction(() =>
      document.getElementById('importStatus').textContent.includes('Opening canceled'),
    );
    assert.equal(await page.locator('#name').inputValue(), unchangedName);
    checks.push('closing the dialog cancels a pending library open even without an intervening edit');
    await fileAction(page, '#starsectorImport');
    await page.locator('[data-library]').filter({ hasText: 'Example' }).click();
    await page.locator('#importClose').click();
    await page.locator('#name').fill('Newer edit during open');
    await page.locator('#name').press('Tab');
    await app.evaluate(() => global.releaseLibrary());
    await page.waitForFunction(() =>
      document.getElementById('importStatus').textContent.includes('project changed'),
    );
    assert.equal(await page.locator('#name').inputValue(), 'Newer edit during open');
    checks.push('late library open cannot overwrite intervening edits');
    for (const item of before) {
      const file = item.path.startsWith(game + path.sep)
        ? detached + item.path.slice(game.length)
        : item.path;
      assert.equal(hash(await fs.readFile(file)), item.hash);
    }
    checks.push('all watched source hull/sprite and bundled example hashes unchanged');
    await fs.writeFile(
      path.join(out, 'result.json'),
      JSON.stringify(
        { passed: true, packaged: !!process.env.SHIPWRIGHT_EXECUTABLE, checks, userData },
        null,
        2,
      ),
    );
    await fs.writeFile(
      path.join(root, 'test-results/import-ui-latest.json'),
      JSON.stringify({ passed: true, output: out, checks }, null, 2),
    );
    console.log('Import/library desktop workflow passed:', out, checks);
  } finally {
    if (app) {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

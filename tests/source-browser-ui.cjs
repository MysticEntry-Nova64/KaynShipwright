const { fileAction, revealSettings } = require('./studio-test-helpers.cjs');
const { _electron: electron } = require('playwright'),
  fs = require('node:fs/promises'),
  path = require('node:path'),
  assert = require('node:assert/strict');
(async () => {
  const root = path.resolve(__dirname, '..'),
    out = await fs.mkdtemp(path.join(root, 'test-results/source-browser-')),
    content = path.join(out, 'mod'),
    userData = path.join(out, 'user');
  await fs.mkdir(path.join(content, 'data/hulls'), { recursive: true });
  await fs.mkdir(path.join(content, 'graphics/ships'), { recursive: true });
  await fs.mkdir(userData);
  const hull = JSON.parse(await fs.readFile(path.join(root, 'assets/verdant.ship'), 'utf8')),
    sprite = await fs.readFile(path.join(root, 'assets/verdant.png'));
  const multi = {
    ...structuredClone(hull),
    hullId: 'multi_fixture',
    hullName: 'Multi fixture',
    spriteName: 'graphics/ships/multi.png',
  };
  const slot = multi.weaponSlots[0];
  slot.locations = [5, 12, 8, -9, -11, 4];
  delete multi.engineSlots;
  delete multi.bounds;
  await fs.writeFile(path.join(content, 'data/hulls/multi.ship'), JSON.stringify(multi));
  await fs.writeFile(path.join(content, multi.spriteName), sprite);
  const bad = {
    ...structuredClone(hull),
    hullId: 'bad_fixture',
    hullName: 'Bad outline',
    spriteName: multi.spriteName,
    bounds: [0, 0, 10, 10, 0, 10, 10, 0],
  };
  await fs.writeFile(path.join(content, 'data/hulls/bad.ship'), JSON.stringify(bad));
  const missing = {
    ...structuredClone(hull),
    hullId: 'missing_fixture',
    hullName: 'Missing sprite',
    spriteName: 'graphics/ships/absent.png',
  };
  await fs.writeFile(path.join(content, 'data/hulls/missing.ship'), JSON.stringify(missing));
  const env = { ...process.env, SHIPWRIGHT_USER_DATA: userData };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch(
    process.env.SHIPWRIGHT_EXECUTABLE
      ? { executablePath: process.env.SHIPWRIGHT_EXECUTABLE, args: [], env }
      : { args: [root], env },
  );
  let counter = 0;
  try {
    const page = await app.firstWindow();
    await revealSettings(page);
    page.setDefaultTimeout(10000);
    page.on('dialog', (d) => d.accept());
    await page.locator('[data-slot]').first().waitFor();
    await app.evaluate(({ dialog }, content) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [content] });
    }, content);
    await fileAction(page, '#starsectorImport');
    await page.locator('#importChooseRoot').click();
    await page.locator('[data-source]').filter({ hasText: 'Bad outline' }).click();
    await page
      .locator('#importStatus')
      .filter({ hasText: 'Preview available. Editing requires resolving:' })
      .waitFor();
    assert.equal(await page.locator('#importPreview').isVisible(), true);
    assert.equal(await page.locator('#importAdd').isDisabled(), true);
    await page.locator('[data-source]').filter({ hasText: 'Missing sprite' }).click();
    await page.locator('#importStatus').filter({ hasText: 'Add to library to choose' }).waitFor();
    assert.equal(await page.locator('#importPreview').isVisible(), false);
    assert.equal(await page.locator('#importAdd').isEnabled(), true);
    await app.evaluate(({ dialog }) => {
      dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
    });
    await page.locator('#importAdd').click();
    await page.locator('#importStatus').filter({ hasText: 'Import canceled' }).waitFor();
    assert.equal(await page.locator('[data-library]').count(), 0);
    await page.locator('[data-source]').filter({ hasText: 'Multi fixture' }).click();
    await page.locator('#importStatus').filter({ hasText: 'Ready to add' }).waitFor();
    await page.locator('#importAdd').click();
    await page.locator('[data-library]').click();
    await page.locator('#importDialog').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('[data-slot]').count(), hull.weaponSlots.length + 2);
    async function exported() {
      const file = path.join(out, 'export-' + counter++ + '.ship');
      await app.evaluate(({ dialog }, file) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
      }, file);
      await fileAction(page, '#export');
      for (let i = 0; i < 100; i++) {
        try {
          return JSON.parse(await fs.readFile(file, 'utf8'));
        } catch (e) {
          if (e.code !== 'ENOENT') {
            throw e;
          }
          await new Promise((r) => setTimeout(r, 10));
        }
      }
      throw Error('Export did not complete');
    }
    const generated = await exported();
    assert.ok(generated.bounds?.length > 0, 'automatic outline is an explicit edit');
    await page.locator('#undo').click();
    const initial = await exported();
    assert.deepEqual(initial.weaponSlots, multi.weaponSlots);
    assert.equal(Object.hasOwn(initial, 'engineSlots'), false);
    assert.equal(Object.hasOwn(initial, 'bounds'), false);
    const marker = page
      .locator(`[data-slot="${slot.id}"][data-position="1"]`)
      .locator('circle,rect')
      .first();
    await marker.hover();
    const box = await marker.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    assert.equal(
      await page.evaluate(
        ([x, y]) => document.elementFromPoint(x, y)?.closest('[data-slot]')?.getAttribute('data-slot'),
        [x, y],
      ),
      slot.id,
    );
    await page.mouse.down();
    await page.mouse.move(x + 25, y + 15, { steps: 5 });
    await page.mouse.up();
    const dragged = (await exported()).weaponSlots[0].locations;
    assert.notDeepEqual(dragged, slot.locations);
    for (let i = 2; i < dragged.length; i++) {
      assert.ok(
        Math.abs(dragged[i] - dragged[i % 2] - (slot.locations[i] - slot.locations[i % 2])) < 1e-8,
      );
    }
    await page.locator('#undo').click();
    assert.deepEqual((await exported()).weaponSlots[0].locations, slot.locations);
    await page.locator('#mountList button').filter({ hasText: slot.id }).first().click();
    await page.locator('#forward').fill('12');
    await page.locator('#forward').press('Tab');
    await page.locator('#port').fill('9');
    await page.locator('#port').press('Tab');
    assert.deepEqual((await exported()).weaponSlots[0].locations, [12, 9, 15, -12, -4, 1]);
    await page.locator('#mirror').click();
    const reflected = await exported();
    assert.deepEqual(reflected.weaponSlots.at(-1).locations, [12, -9, 15, 12, -4, -1]);
    await page.locator('#undo').click();
    assert.equal((await exported()).weaponSlots.length, multi.weaponSlots.length);
    await page.locator('#redo').click();
    assert.deepEqual(
      (await exported()).weaponSlots.at(-1).locations,
      reflected.weaponSlots.at(-1).locations,
    );
    await page.locator('#scale').fill('1.1');
    await page.locator('#resize').click();
    assert.deepEqual(
      (await exported()).weaponSlots[0].locations,
      [12, 9, 15, -12, -4, 1].map((n) => n * 1.1),
    );
    await page.screenshot({ path: path.join(out, 'multi-position-editor.png') });
    assert.deepEqual(
      JSON.parse(await fs.readFile(path.join(content, 'data/hulls/multi.ship'), 'utf8')),
      multi,
    );
    await fs.writeFile(
      path.join(root, 'test-results/source-browser-ui.json'),
      JSON.stringify(
        {
          passed: true,
          installed: !!process.env.SHIPWRIGHT_EXECUTABLE,
          output: out,
          checks: [
            'invalid geometry still previews but cannot import',
            'missing sprite offers manual selection; cancel leaves library intact',
            'multi-position import renders every location',
            'Undo automatic outline restores all positions and omitted arrays',
            'inspector move, mirror, Undo/Redo and scaling preserve all positions',
            'source bytes unchanged',
          ],
        },
        null,
        2,
      ),
    );
    console.log('Source browser and multi-position desktop checks passed', out);
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

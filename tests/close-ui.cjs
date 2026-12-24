const { fileAction, revealSettings } = require('./studio-test-helpers.cjs');
const _electron =
    process.env.SHIPWRIGHT_TEST_HIDDEN === '1'
      ? require('./quality-isolation.cjs')
      : require('playwright')._electron,
  fs = require('node:fs/promises'),
  path = require('node:path'),
  assert = require('node:assert/strict');
(async () => {
  const root = path.resolve(__dirname, '..'),
    outRoot = process.env.SHIPWRIGHT_CLOSE_OUTPUT || path.join(root, 'test-results/close'),
    out = path.join(outRoot, 'run-' + Date.now()),
    profile = path.join(out, 'profile');
  await fs.mkdir(profile, { recursive: true });
  const base = {
    version: 1,
    hull: JSON.parse(await fs.readFile(path.join(root, 'assets/verdant.ship'), 'utf8')),
    image:
      'data:image/png;base64,' +
      (await fs.readFile(path.join(root, 'assets/verdant.png'))).toString('base64'),
  };
  const value = {
    format: 1,
    active: 0,
    documents: [
      {
        id: 'close-fixture',
        project: base,
        dirty: true,
        zoom: 1,
        selected: '',
        tool: 'bounds',
        autoAttempted: true,
      },
    ],
  };
  await fs.writeFile(path.join(profile, 'workspace-v1.json'), JSON.stringify(value));
  await fs.writeFile(path.join(profile, 'workspace-v1.json.previous'), JSON.stringify(value));
  const savedFile = path.join(out, 'saved-project.shipwright.json');
  await fs.writeFile(savedFile, JSON.stringify(base));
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
    await revealSettings(page);
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.waitForFunction(() => document.getElementById('name').value.length > 0);
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBoxSync = () => {
        throw Error('Native close dialog must not be used');
      };
    });
  }
  async function requestClose() {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
    await page.locator('#closeDialog').waitFor({ state: 'visible' });
  }
  async function exitWith(id) {
    const closed = app.waitForEvent('close');
    await page.locator(id).click();
    await closed;
    await app.close();
  }
  try {
    await launch();
    await requestClose();
    assert.equal(
      await page.locator('#closeKeepEditing').evaluate((e) => e === document.activeElement),
      true,
    );
    const recover = await page.locator('#closeRecover').boundingBox(),
      all = await page.locator('#closeAll').boundingBox();
    assert.ok(all.y > recover.y + recover.height);
    await page.screenshot({ path: path.join(out, 'close-menu.png') });
    await page.locator('#closeKeepEditing').click();
    assert.equal(await page.locator('#closeDialog').isVisible(), false);
    await requestClose();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#closeDialog').isVisible(), false);
    checks.push(
      'custom dark dialog, Keep editing default focus, Escape cancels, Close all below Close with recovery, no native message box',
    );
    await page.locator('#name').fill('Immediate recovered edit');
    await page.locator('#name').press('Tab');
    await requestClose();
    await exitWith('#closeRecover');
    let stored = JSON.parse(await fs.readFile(path.join(profile, 'workspace-v1.json'), 'utf8'));
    assert.equal(stored.documents[0].project.hull.hullName, 'Immediate recovered edit');
    await launch();
    assert.equal(await page.locator('#name').inputValue(), 'Immediate recovered edit');
    checks.push('Close with recovery flushes immediate unsaved edit and actual restart restores it');
    await app.evaluate(({ ipcMain }) => {
      globalThis.__closeWrite = ipcMain._invokeHandlers.get('workspace-write');
      ipcMain.removeHandler('workspace-write');
      ipcMain.handle('workspace-write', () => {
        throw Error('Injected recovery failure');
      });
    });
    await requestClose();
    await page.locator('#closeRecover').click();
    await page.locator('#closeError').filter({ hasText: 'Injected recovery failure' }).waitFor();
    assert.equal(await page.locator('#closeAll').isEnabled(), true);
    assert.equal(await page.locator('#name').inputValue(), 'Immediate recovered edit');
    checks.push('failed recovery keeps app/designs open and re-enables actions');
    await app.evaluate(({ ipcMain }) => {
      globalThis.__prepareExit = ipcMain._invokeHandlers.get('prepare-exit');
      ipcMain.removeHandler('prepare-exit');
      ipcMain.handle('prepare-exit', () => {
        throw Error('Injected clear failure');
      });
    });
    await page.locator('#closeAll').click();
    await page.locator('#closeError').filter({ hasText: 'Injected clear failure' }).waitFor();
    assert.equal(await page.locator('#closeKeepEditing').isEnabled(), true);
    await fs.access(path.join(profile, 'workspace-v1.json'));
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('prepare-exit');
      ipcMain.handle('prepare-exit', globalThis.__prepareExit);
    });
    checks.push('failed clear keeps designs/recovery open instead of claiming closure');
    await exitWith('#closeAll');
    await assert.rejects(fs.access(path.join(profile, 'workspace-v1.json')));
    await assert.rejects(fs.access(path.join(profile, 'workspace-v1.json.previous')));
    assert.equal(await fs.readFile(savedFile, 'utf8'), JSON.stringify(base));
    await launch();
    await page.locator('#count').filter({ hasText: '23' }).waitFor();
    assert.equal(await page.locator('#name').inputValue(), 'Verdant');
    checks.push(
      'Close all exits, clears both recovery copies, leaves saved project intact, and restart opens fresh example rather than old drafts',
    );
    assert.deepEqual(errors, []);
    await fs.writeFile(
      path.join(out, 'result.json'),
      JSON.stringify(
        {
          passed: true,
          packaged: !!process.env.SHIPWRIGHT_EXECUTABLE,
          version: require('../package.json').version,
          checks,
          errors,
        },
        null,
        2,
      ),
    );
    console.log('PASS ' + checks.length + ' close-menu UI checks; ' + out);
  } finally {
    await app?.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await app?.close().catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

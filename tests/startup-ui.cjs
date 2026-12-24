const { fileAction, revealSettings } = require('./studio-test-helpers.cjs');
const { _electron: electron } = require('playwright');
const fs = require('node:fs/promises'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  { spawn } = require('node:child_process');
(async () => {
  const root = path.resolve(__dirname, '..'),
    out = await fs.mkdtemp(path.join(root, 'test-results/startup-ui-')),
    game = path.join(out, 'Starsector'),
    core = path.join(game, 'starsector-core');
  await fs.mkdir(path.join(core, 'data/hulls'), { recursive: true });
  await fs.mkdir(path.join(core, 'graphics/ships'), { recursive: true });
  const hull = JSON.parse(await fs.readFile(path.join(root, 'assets/verdant.ship'), 'utf8'));
  hull.hullId = 'startup_fixture';
  hull.hullName = 'Startup fixture';
  hull.spriteName = 'graphics/ships/startup_fixture.png';
  const ship = path.join(core, 'data/hulls/startup.ship');
  await fs.writeFile(ship, JSON.stringify(hull));
  await fs.copyFile(path.join(root, 'assets/verdant.png'), path.join(core, hull.spriteName));
  let app, page, env;
  const errors = [],
    checks = [];
  async function launch(profile, candidates) {
    env = {
      ...process.env,
      SHIPWRIGHT_USER_DATA: path.join(out, profile),
      SHIPWRIGHT_LOCATION_CANDIDATES: JSON.stringify(candidates),
    };
    delete env.ELECTRON_RUN_AS_NODE;
    app = await electron.launch(
      process.env.SHIPWRIGHT_EXECUTABLE
        ? { executablePath: process.env.SHIPWRIGHT_EXECUTABLE, args: [], env }
        : { args: [root], env },
    );
    page = await app.firstWindow();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.locator('[data-slot]').first().waitFor();
  }
  async function close() {
    if (!app) {
      return;
    }
    const process = app.process();
    const exit =
      process.exitCode === null
        ? new Promise((resolve) => process.once('exit', resolve))
        : Promise.resolve();
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await exit;
    app = null;
  }
  async function choices(files) {
    await app.evaluate(({ dialog }, files) => {
      global.startupChoices = files;
      dialog.showOpenDialog = async (...args) => {
        global.lastPickerOptions = args.at(-1);
        const file = global.startupChoices.shift();
        return file ? { canceled: false, filePaths: [file] } : { canceled: true, filePaths: [] };
      };
    }, files);
  }
  try {
    await launch('found', [game]);
    const detected = await page.evaluate(() => window.desktop.starsectorLocation());
    assert.equal(detected.installation, game);
    assert.equal(await page.locator('#locationDialog').isVisible(), false);
    checks.push('first-run discovery persists a valid installation without a missing-location dialog');
    await fileAction(page, '#starsectorImport');
    assert.equal(await page.locator('#importEmptyGuide').isVisible(), true);
    assert.ok(
      await page.locator('#importEmptyGuide img').evaluate((i) => i.complete && i.naturalWidth > 0),
    );
    await page.screenshot({ path: path.join(out, 'folder-guide.png') });
    await choices([null]);
    await page.locator('#importChooseRoot').click();
    await page.locator('#importStatus').filter({ hasText: 'Folder selection canceled' }).waitFor();
    assert.equal(await page.locator('#importEmptyGuide').isVisible(), true);
    await choices([game]);
    await page.locator('#importChooseRoot').click();
    await page.locator('[data-source]').waitFor();
    assert.equal(await page.locator('#importEmptyGuide').isVisible(), false);
    assert.equal(await app.evaluate(() => global.lastPickerOptions.defaultPath), game);
    await page.locator('[data-source]').click();
    await page.locator('#importStatus').filter({ hasText: 'Ready to add' }).waitFor();
    assert.equal(await page.locator('#importPreview').isVisible(), true);
    await page.locator('#importClose').click();
    checks.push(
      'supplied folder guide survives cancellation and is replaced by the selected folder list and ship preview',
    );
    await revealSettings(page);
    await page.locator('#name').fill('Unsaved primary instance');
    await page.locator('#name').press('Tab');
    if (env.SHIPWRIGHT_TEST_HIDDEN !== '1') {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
    }
    const executable = process.env.SHIPWRIGHT_EXECUTABLE || require('electron'),
      args = process.env.SHIPWRIGHT_EXECUTABLE ? [] : [root];
    const second = spawn(executable, args, { env, windowsHide: true, stdio: 'pipe' });
    let secondaryLog = '';
    second.stdout.on('data', (b) => (secondaryLog += b));
    second.stderr.on('data', (b) => (secondaryLog += b));
    const secondExit = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        second.kill();
        reject(Error('Second instance did not exit'));
      }, 10000);
      second.once('error', reject);
      second.once('exit', (code) => {
        clearTimeout(timer);
        resolve(code);
      });
    });
    assert.equal(await secondExit, 0);
    await page.locator('#instanceNotice').waitFor();
    assert.equal(await page.locator('#name').inputValue(), 'Unsaved primary instance');
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1);
    assert.equal(
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized()),
      false,
    );
    await page.screenshot({ path: path.join(out, 'single-instance-notice.png') });
    await fs.writeFile(path.join(out, 'secondary-process.log'), secondaryLog);
    checks.push(
      'real second process exits cleanly, keeps primary window, shows notice and preserves unsaved work',
    );
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1080, 720));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: path.join(out, 'minimum-window.png') });
    await close();
    await launch('missing', []);
    await page.locator('#locationDialog').waitFor();
    await page.waitForFunction(() => {
      const i = document.querySelector('#locationDialog img');
      return i.complete && i.naturalWidth > 0;
    });
    assert.ok(
      await page.locator('#locationDialog img').evaluate((i) => i.complete && i.naturalWidth > 0),
    );
    await page.screenshot({ path: path.join(out, 'missing-location.png') });
    await choices([null]);
    await page.locator('#locationChoose').click();
    await page.locator('#locationStatus').filter({ hasText: 'No folder selected' }).waitFor();
    assert.equal(await page.locator('#locationDialog').isVisible(), true);
    await choices([out]);
    await page.locator('#locationChoose').click();
    await page
      .locator('#locationStatus')
      .filter({ hasText: 'containing starsector-core/data/hulls' })
      .waitFor();
    assert.equal(await page.locator('#locationDialog').isVisible(), true);
    await choices([path.join(game, 'starsector-core')]);
    await page.locator('#locationChoose').click();
    await page.locator('#locationDialog').waitFor({ state: 'hidden' });
    assert.equal(
      JSON.parse(await fs.readFile(path.join(out, 'missing/starsector-location.json'), 'utf8'))
        .installation,
      game,
    );
    checks.push(
      'missing-location illustration/dialog, cancel, invalid folder, and normalized valid selection work',
    );
    await fileAction(page, '#starsectorImport');
    assert.equal(await page.locator('#importEmptyGuide').isVisible(), true);
    await choices([ship]);
    await page.locator('#importChooseShip').click();
    await page.locator('#importStatus').filter({ hasText: 'Added to your library' }).waitFor();
    assert.equal(await page.locator('#importEmptyGuide').isVisible(), false);
    assert.equal(await page.locator('[data-library]').count(), 1);
    await page.locator('#importClose').click();
    await close();
    checks.push('choosing a .ship directly removes the folder guide after successful import');
    await launch('missing', []);
    const remembered = await page.evaluate(() => window.desktop.starsectorLocation());
    assert.equal(remembered.installation, game);
    assert.equal(await page.locator('#locationDialog').isVisible(), false);
    assert.equal(await page.locator('[data-flow="import"]').count(), 4);
    assert.equal(await page.locator('[data-flow="export"]').count(), 2);
    assert.deepEqual(errors, []);
    checks.push(
      'restart reuses saved location; import/export SVG icons remain accessible with text labels',
    );
    await close();
    await launch('later', []);
    await page.locator('#locationDialog').waitFor();
    await page.locator('#locationLater').click();
    await page.locator('#locationDialog').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('[data-slot]').count(), 23);
    await fileAction(page, '#starsectorImport');
    assert.equal(await page.locator('#importEmptyGuide').isVisible(), true);
    checks.push('Not now keeps the editor and source-folder guide usable without a configured game');
    await fs.writeFile(
      path.join(root, 'test-results/startup-ui.json'),
      JSON.stringify(
        {
          passed: true,
          installed: !!process.env.SHIPWRIGHT_EXECUTABLE,
          output: out,
          checks,
          pageErrors: errors,
        },
        null,
        2,
      ),
    );
    console.log('Startup/single-instance/guide checks passed:', out, checks);
  } finally {
    await close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

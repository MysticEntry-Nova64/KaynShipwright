const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { _electron } = require('playwright');
const root = path.resolve(__dirname, '..');
const out = path.resolve(
  process.env.HARBOR_SHOTS || path.join(root, 'test-results', 'harbor-' + Date.now()),
);
fs.mkdirSync(path.join(root, 'test-results'), { recursive: true });
const profile = fs.mkdtempSync(path.join(root, 'test-results', 'profile-'));
const game = path.join(profile, 'Game');
fs.mkdirSync(path.join(game, 'starsector-core', 'data', 'hulls'), { recursive: true });
fs.mkdirSync(out, { recursive: true });
const env = {
  ...process.env,
  SHIPWRIGHT_USER_DATA: profile,
  SHIPWRIGHT_TEST_HIDDEN: '1',
  SHIPWRIGHT_LOCATION_CANDIDATES: '[]',
};
delete env.ELECTRON_RUN_AS_NODE;
(async () => {
  for (let pass = 0; pass < 3; pass++) {
    const app = await _electron.launch({
      executablePath: process.env.SHIPWRIGHT_EXECUTABLE,
      args: process.env.SHIPWRIGHT_EXECUTABLE ? [] : [root],
      env,
    });
    try {
      const p = await app.firstWindow(),
        q = (s) => p.locator(s),
        key = (k) => p.keyboard.press(k),
        focus = () => p.evaluate(() => document.activeElement.id);
      const errors = [];
      p.on('pageerror', (e) => errors.push(String(e)));
      p.setDefaultTimeout(9000);
      const shot = async (n) => {
        await p.evaluate(() => document.fonts.ready);
        await p.screenshot({ path: path.join(out, n + '.png') });
      };
      const size = async (w, h) => {
        await app.evaluate(
          ({ BrowserWindow }, wh) => BrowserWindow.getAllWindows()[0].setContentSize(...wh),
          [w, h],
        );
        await p.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [w, h]);
      };
      await q('[data-slot]').first().waitFor();
      const version = require('../package.json').version;
      assert.equal(await app.evaluate(({ app }) => app.getVersion()), version);
      assert.equal(await q('h1 small').innerText(), 'V' + version);
      assert.ok((await p.title()).endsWith('V' + version));
      if (pass === 2) {
        assert.equal((await p.evaluate(() => window.desktop.starsectorLocation())).installation, game);
        assert.equal(await q('#locationDialog').isVisible(), false);
        await shot('Remembered');
        console.log('Valid folder retained across restart');
        continue;
      }
      await q('#locationDialog').waitFor();
      assert.equal(await q('#locationLater').innerText(), 'Not now');
      assert.match(
        await q('#locationReason').innerText(),
        /automatically.*\nChoose the folder that contains starsector-core/,
      );
      assert.equal(await q('#labStyle').count(), 0);
      assert.equal(await p.evaluate(() => document.body.dataset.style), 'Harbor');
      await key('Control+f');
      assert.equal(await q('#actionDialog').isVisible(), false);
      if (pass === 1) {
        await shot('PromptAgain');
        assert.equal(await p.evaluate(() => localStorage.getItem('lab.style')), 'Folio');
        await app.evaluate(
          ({ dialog }, dir) =>
            (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })),
          game,
        );
        await q('#locationChoose').click();
        await q('#locationDialog').waitFor({ state: 'hidden' });
        await shot('Accepted');
        console.log('Dismissal prompted again, legacy setting inert, valid folder accepted');
        continue;
      }
      await p.evaluate(() => localStorage.setItem('lab.style', 'Folio'));
      await app.evaluate(({ session }) => session.defaultSession.flushStorageData());
      await size(1080, 720);
      await q('#locationAssistant').evaluate((i) => i.decode());
      await shot('Oops');
      for (const choice of [null, profile]) {
        await app.evaluate(
          ({ dialog }, dir) =>
            (dialog.showOpenDialog = async () => ({ canceled: !dir, filePaths: dir ? [dir] : [] })),
          choice,
        );
        await q('#locationChoose').click();
        await q('#locationStatus')
          .filter({ hasText: choice ? 'data/hulls' : 'No folder selected' })
          .waitFor();
        assert.equal(await focus(), 'locationChoose');
        await shot(choice ? 'Invalid' : 'Canceled');
      }
      await q('#locationLater').click();
      await shot('Deferred');
      await key('Control+k');
      assert.equal(await q('#actionDialog').isVisible(), false);
      for (const [w, h] of [
        [1080, 720],
        [1440, 960],
        [2560, 1378],
      ]) {
        await size(w, h);
        const result = await p.evaluate(() => {
          const box = (s) => document.querySelector(s).getBoundingClientRect();
          const version = box('h1 small'),
            find = box('#findAction'),
            nav = box('nav');
          return [
            version.width,
            find.left - version.right,
            nav.left - find.right,
            box('header').height,
            document.documentElement.scrollWidth - innerWidth,
          ];
        });
        console.log(w, result);
        assert.ok(
          result[0] > 0 &&
            result[1] > 0 &&
            result[1] < 40 &&
            result[2] > 0 &&
            result[3] < 65 &&
            result[4] === 0,
        );
        if (w === 1080) {
          await shot('Studio');
        }
      }
      await size(1440, 960);
      await shot('StudioLarge');
      await q('#findAction').click();
      assert.equal(await focus(), 'actionQuery');
      assert.equal(await q('#actions button').count(), 20);
      await shot('Find');
      await key('Escape');
      assert.equal(await focus(), 'findAction');
      await q('#openMenu summary').click();
      await key('Tab');
      await key('Control+f');
      await q('#actionQuery').fill('folio');
      assert.equal(await q('#actions button').count(), 0);
      await key('Escape');
      assert.ok(await q('#openMenu summary').evaluate((e) => e === document.activeElement));
      await q('#mountSearch').fill('ME01');
      await key('Control+f');
      await q('#actionQuery').fill('layer');
      await key('Control+f');
      await key('Escape');
      assert.equal(await focus(), 'mountSearch');
      assert.equal(await q('#mountSearch').inputValue(), 'ME01');
      for (const [query, target] of [
        ['layers', '#layerControls[open]'],
        ['place mirror', '#placementControls[open]'],
        ['tool help', '#helpDialog'],
        ['find mount', '#mountSearch:focus'],
        ['compare', '#comparisonDialog'],
        ['folder', '#importDialog'],
        ['review', '#exportReviewDialog'],
        ['reset workspace', '#resetDialog'],
        ['scale ship', '#shipDetails[open]'],
      ]) {
        if (await q('#toolsPanel').isVisible()) {
          await q('#toolsToggle').click();
        }
        await key('Control+f');
        await q('#actionQuery').fill(query);
        await key('Enter');
        await q(target).waitFor();
        if (target.endsWith('Dialog')) {
          await key('Escape');
        }
      }
      if (await q('#toolsPanel').isVisible()) {
        await q('#toolsToggle').click();
      }
      await q('#focusMount').selectOption('LE01');
      await require('./inspector.cjs')({ app, p, q, key, shot, size, focus });
      await shot('Focus');
      assert.deepEqual(errors, []);
      console.log('Original destinations, escape return, modal guard and sizes passed');
    } finally {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
      await app.close();
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

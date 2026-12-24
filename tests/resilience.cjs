const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { _electron } = require('playwright');
const { fileAction } = require('./studio-test-helpers.cjs');
const root = path.resolve(__dirname, '..');
const out = path.resolve(
  process.env.LAB_STRESS_VIEWS || path.join(root, 'test-results', 'durability-' + Date.now()),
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
    pref = 'shipwright.panels.v1';
  for (const stage of ['setup', 'override', 'normal', 'malformed', 'verify']) {
    const args = env.SHIPWRIGHT_EXECUTABLE ? [] : [root];
    if (stage === 'override') {
      args.push('--show-panels');
    }
    const app = await _electron.launch({ executablePath: env.SHIPWRIGHT_EXECUTABLE, args, env });
    try {
      const p = await app.firstWindow(),
        q = (s) => p.locator(s),
        key = (k) => p.keyboard.press(k);
      p.setDefaultTimeout(15000);
      p.on('pageerror', (e) => errors.push(String(e)));
      const shot = (n) => p.screenshot({ path: path.join(out, n + '.png') });
      await q('#locationLater').click();
      await q('[data-slot]').first().waitFor();
      const ready = () => q('#workspaceState').filter({ hasText: 'up to date' }).waitFor();
      await ready();
      const panels = () =>
        p.evaluate(() =>
          ['toolsToggle', 'inspectorToggle'].map(
            (id) => document.getElementById(id).getAttribute('aria-expanded') === 'true',
          ),
        );
      console.log(stage, await panels());
      if (stage === 'setup') {
        await q('[data-mount-id="ME01"]').click();
        await q('#arc').fill('95');
        await q('#arc').press('Tab');
        await q('#toolsToggle').click();
        await q('#inspectorToggle').click();
        await ready();
        await shot('Hidden');
      } else {
        assert.equal(await q('#arc').inputValue(), '95');
        assert.match(await q('#projectFileState').textContent(), /Unsaved/);
        if (stage === 'override') {
          assert.deepEqual(await panels(), [true, true]);
          assert.deepEqual(await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), pref), {
            tools: false,
            inspector: false,
          });
          await shot('Temporary');
          await key('Control+f');
          assert.equal(await q('#actions [role=group]').count(), 5);
          assert.equal(await q('#actions button').count(), 20);
          await shot('Grouped');
          await key('ArrowUp');
          assert.ok(
            await q('#actions button')
              .last()
              .evaluate((e) => e === document.activeElement),
          );
          await shot('Last');
          await key('ArrowDown');
          assert.ok(await q('#actionQuery:focus').isVisible());
          await q('#actionQuery').fill('Hull ID');
          assert.equal(await q('#actions [role=group]').count(), 0);
          await key('Enter');
          assert.ok(await q('#hullId:focus').isVisible());
        }
        if (stage === 'normal') {
          assert.deepEqual(await panels(), [false, false]);
          await p.evaluate((k) => localStorage.setItem(k, '{broken'), pref);
        }
        if (stage === 'malformed') {
          assert.deepEqual(await panels(), [true, true]);
          await p.evaluate(() => {
            window.originalWrite = Storage.prototype.setItem;
            Storage.prototype.setItem = () => {
              throw new Error('test denied');
            };
          });
          await q('#resetWorkspace').click();
          await q('#resetApply').click();
          await q('#resetNotice[data-warning]').waitFor();
          assert.match(await q('#resetResult').textContent(), /could not be saved/);
          await shot('Denied');
          await p.evaluate(() => (Storage.prototype.setItem = window.originalWrite));
          await q('#resetDismiss').click();
          await q('#resetWorkspace').click();
          await q('#resetApply').click();
          await q('#resetNotice:not([data-warning])').waitFor();
          await ready();
        }
        if (stage === 'verify') {
          assert.deepEqual(await panels(), [true, true]);
          assert.deepEqual(await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), pref), {
            tools: true,
            inspector: true,
          });
          const sample = await p.evaluate(() => {
            const counts = [];
            for (let i = 0; i < 100; i++) {
              for (const id of ['toolsToggle', 'inspectorToggle', 'findAction']) {
                document.getElementById(id).click();
              }
              counts.push(document.querySelectorAll('#actions button').length);
              document.getElementById('actionClose').click();
              document.getElementById('resetWorkspace').click();
              document.getElementById('resetCancel').click();
            }
            return counts;
          });
          assert.ok(sample.every((x) => x === 20));
          assert.deepEqual(await panels(), [true, true]);
          assert.equal(await q('dialog[open]').count(), 0);
          assert.equal(await q('#arc').inputValue(), '95');
          await shot('After');
        }
      }
      await app.evaluate(({ session }) => session.defaultSession.flushStorageData());
    } finally {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
      await app.close();
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS five launches, temporary panels, saved state unchanged, Find groups, rank, malformed preferences, write denial and retry, 100 synchronous cycles',
  );
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

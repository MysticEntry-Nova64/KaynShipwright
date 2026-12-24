const path = require('path'),
  fs = require('fs'),
  assert = require('node:assert/strict');
const root = process.env.CAPTURE,
  dir = fs.mkdtempSync(path.join(root, 'Evidence', 'walk-'));
console.log(dir);
(async () => {
  const app = await require('./quality-isolation.cjs').launch({
    executablePath: process.env.SHIPWRIGHT_EXECUTABLE,
    args: [],
    env: {
      ...process.env,
      SHIPWRIGHT_TEST_HIDDEN: '1',
      SHIPWRIGHT_USER_DATA: dir,
      SHIPWRIGHT_LOCATION_CANDIDATES: '[]',
    },
  });
  try {
    const p = await app.firstWindow(),
      q = (s) => p.locator(s),
      key = (k) => p.keyboard.press(k),
      click = (id) => q('#' + id).click();
    const errs = [];
    p.on('pageerror', (e) => {
      errs.push(e.message);
      console.error(e.stack);
    });
    p.setDefaultTimeout(4500);
    const shot = async (n) => {
      await p.waitForTimeout(300);
      const b = await app.evaluate(async ({ BrowserWindow }) =>
        (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
          .toPNG()
          .toString('base64'),
      );
      fs.writeFileSync(path.join(dir, n + '.png'), Buffer.from(b, 'base64'));
    };
    const find = async (t) => {
      await key('Control+f');
      await q('#actionQuery').fill(t);
      await key('Enter');
    };
    if (process.env.THEME) {
      await p.evaluate(
        (theme) =>
          localStorage.setItem(
            'shipwright.preferences',
            JSON.stringify({ version: 1, theme, scale: 100, density: 'compact' }),
          ),
        process.env.THEME,
      );
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1080, 720));
      await p.reload();
    }
    if (process.env.TOUR) {
      await shot('location');
    }
    await click('locationLater');
    await p.waitForTimeout(500);
    await shot('workspace');
    assert.equal(
      await p.title(),
      require('../package.json').productName + ' V' + require('../package.json').version,
    );
    if (process.env.TOUR) {
      const checks = [];
      for (const id of [
        'openMenu',
        'moreMenu',
        'shipNav',
        'keys',
        'brandSettings',
        'helpAction',
        'findAction',
        'raw',
        'loadouts',
        'statisticsView',
        'performanceView',
        'dataBrowser',
        'systemIndex',
        'docks',
        'systems',
        'referenceShip',
        'origin',
        'assembly',
        'compareScale',
        'resetWorkspace',
        'reviewExport',
      ]) {
        if (
          [
            'raw',
            'loadouts',
            'statisticsView',
            'performanceView',
            'dataBrowser',
            'systemIndex',
          ].includes(id)
        ) {
          await q('#shipNav summary').first().click();
        }
        const item = q('#' + id);
        if (['openMenu', 'moreMenu', 'shipNav'].includes(id)) {
          await item.locator('summary').first().click();
        } else {
          await item.evaluate((b) => b.click());
        }
        await shot(id);
        const check = await p.evaluate(() =>
          Array.from(document.querySelectorAll('dialog[open],details.file-menu[open]')).map((e) => [
            e.id,
            e.scrollWidth - e.clientWidth,
            e.innerText.slice(0, 40),
          ]),
        );
        checks.push([id, check]);
        await p.reload();
        await q('#droppedDesigns button.active').waitFor();
        if (await q('#locationLater').isVisible()) {
          await click('locationLater');
        }
        await p.waitForTimeout(500);
        await shot('workspace');
        assert.equal(
          await p.title(),
          require('../package.json').productName + ' V' + require('../package.json').version,
        );
      }
      for (const id of await q('#editTool option').evaluateAll((elements) =>
        elements.map((e) => e.value),
      )) {
        await q('#editTool').selectOption(id);
        await shot('tool-' + id);
        assert.equal(await q('#editTool').inputValue(), id);
      }
      console.log(JSON.stringify(checks));
      assert.deepEqual(errs, []);
      return;
    }
    await find('Collision scan radius');
    await q('#scanFit').waitFor();
    await shot('warning');
    await click('scanFit');
    assert.ok(await q('#scanFit').isHidden());
    await key('Control+z');
    await q('#scanFit').waitFor();
    await key('Control+y');
    await q('#scanFit').waitFor({ state: 'hidden' });
    await shot('fit');
    await find('section workload');
    await click('as-example');
    await q('#as-list option').first().waitFor({ state: 'attached' });
    await q('#as-library > summary').click();
    const field = async (id, v) => {
      await q('#as-' + id).fill(v);
      await key('Tab');
    };
    await q('#as-integrity').evaluate((e) => (e.closest('details').open = true));
    await field('integrity', '3000');
    await field('plating', '200');
    await click('as-undo');
    assert.equal(await q('#as-plating').inputValue(), '400');
    await click('as-redo');
    assert.equal(await q('#as-plating').inputValue(), '200');
    await q('#as-integrity').scrollIntoViewIfNeeded();
    await shot('properties');
    await click('as-templateSave');
    await p.waitForTimeout(500);
    const template = fs.readdirSync(dir).find((x) => x.endsWith('.assembly.json'));
    assert.ok(template);
    const chooser = p.waitForEvent('filechooser');
    await click('as-insert');
    await (await chooser).setFiles(path.join(dir, template));
    await p.waitForTimeout(400);
    assert.equal(await q('#as-list option').count(), 3);
    await shot('template');
    await click('as-undo');
    assert.equal(await q('#as-list option').count(), 2);
    await q('#as-list').selectOption('1');
    await field('group', 'Port wing');
    await field('label', 'Cargo pod');
    await q('#as-kind').selectOption('cargo');
    await click('as-apply');
    assert.ok(+(await q('#as-cargo').inputValue()) > 0);
    await shot('component');
    await q('[data-hold="1"]').uncheck();
    await shot('damage');
    if (true) {
      await click('as-trip');
      await q('#cpCrew').evaluate((e) => (e.closest('details').open = true));
      await q('#cpCrew').fill('302');
      await q('#cpCrew').dispatchEvent('change');
      await q('tr').filter({ hasText: 'Excess personnel' }).first().scrollIntoViewIfNeeded();
      assert.match(await q('#cvScope').textContent(), /intact capacity/);
      await shot('campaign');
      await key('Escape');
    }
    await q('[data-hold="1"]').check();
    await click('as-clone');
    const count = () => q('#as-list option').count();
    assert.equal(await count(), 3);
    await click('as-undo');
    assert.equal(await count(), 2);
    await click('as-redo');
    assert.equal(await count(), 3);
    await click('as-turn');
    await click('as-flip');
    await click('as-shift');
    await click('as-save');
    await p.waitForTimeout(350);
    console.log(await q('#as-status').textContent());
    const open = async (file) => {
      const wait = p.waitForEvent('filechooser');
      await click('as-open');
      await (await wait).setFiles(file);
      await p.waitForTimeout(200);
    };
    await open(
      path.join(
        dir,
        fs
          .readdirSync(dir)
          .filter((x) => x !== template)
          .find((x) => x.endsWith('.assembly.json')),
      ),
    );
    assert.equal(await count(), 3);
    await open(path.join(process.env.LABROOT, 'Limits', 'power.assembly.json'));
    const reveal = async (id) =>
      q('#as-' + id).evaluate((e) => {
        e.open = true;
        e.scrollIntoView({ block: 'center' });
      });
    await reveal('links');
    const support = async (text) => assert.ok((await q('#as-effective').innerText()).includes(text));
    await support('180 deg / 100%');
    assert.equal(await q('#as-surge').evaluate((e) => e.hidden), true);
    await shot('intact');
    await click('as-simLoss');
    await support('120 deg / 60%');
    await shot('lost');
    await q('[data-hold="2"]').uncheck();
    await support('90 deg / 40%');
    await shot('both');
    if (process.env.STAGE !== 'A2' && process.env.STAGE !== 'B') {
      await q('#assemblyDialog').evaluate((e) => e.close());
      await p.waitForTimeout(150);
      assert.equal(await q('[data-hold]').count(), 0);
      await p.evaluate(() => document.getElementById('assembly').click());
      await support('90 deg / 40%');
      assert.equal(await q('[data-hold]').count(), 2);
    }
    await click('as-restore');
    await field('powerShare', '90');
    assert.equal(await q('#as-powerShare').inputValue(), '40');
    await field('arcShare', '32');
    await click('as-undo');
    assert.equal(await q('#as-arcShare').inputValue(), '60');
    await click('as-redo');
    assert.equal(await q('#as-arcShare').inputValue(), '32');
    await click('as-save');
    await p.waitForTimeout(500);
    const saved = fs
      .readdirSync(dir)
      .find(
        (x) =>
          x.endsWith('.assembly.json') &&
          JSON.parse(fs.readFileSync(path.join(dir, x))).parts[0]?.arcShare === 32,
      );
    assert.ok(saved);
    await open(path.join(dir, saved));
    assert.equal(await q('#as-arcShare').inputValue(), '32');
    await q('#as-links').evaluate((e) => (e.open = false));
    if (await q('#as-inspect').count()) {
      await reveal('inspect');
      await q('#as-paths').check();
      const check = async (n) =>
        assert.match(
          await q('#as-totals').innerText(),
          new RegExp('Scan overlaps: 1 / Outline contacts: ' + n),
        );
      await check(0);
      await shot('scans');
      await field('x', '80');
      await check(1);
      await click('as-contact');
      assert.equal(await q('#as-x').inputValue(), '104');
      await reveal('inspect');
      await shot('touch');
      await click('as-undo');
      await check(0);
      await q('#as-inspect').evaluate((e) => (e.open = false));
    }
    await open(path.join(process.env.LABROOT, 'Limits', 'single.assembly.json'));
    await reveal('links');
    await reveal('supportOptions');
    assert.ok(
      await q('#assemblyDialog').evaluate((e) => {
        const ids = [...e.querySelectorAll('[id]')].map((a) => a.id);
        return new Set(ids).size === ids.length;
      }),
    );
    await support('100% flux capacity');
    assert.ok(await q('#as-surge').isVisible());
    await shot('reserve');
    await click('as-simLoss');
    await support('70% flux capacity');
    await q('#as-backup').selectOption('2');
    await support('Backup active for #1');
    await reveal('supportOptions');
    await shot('backed');
    await q('[data-hold="2"]').uncheck();
    await support('75% ballistic damage');
    await support('Backup unavailable');
    await shot('loss');
    await click('as-restore');
    await click('as-undo');
    assert.equal(await q('#as-backup').inputValue(), '0');
    await click('as-redo');
    assert.equal(await q('#as-backup').inputValue(), '2');
    await field('capacityShare', '100');
    assert.equal(await q('#as-capacityShare').inputValue(), '30');
    await click('as-save');
    await p.waitForTimeout(500);
    const savedRelay = fs
      .readdirSync(dir)
      .find(
        (x) =>
          x.endsWith('.assembly.json') &&
          JSON.parse(fs.readFileSync(path.join(dir, x))).parts[0]?.backupKey === 2,
      );
    assert.ok(savedRelay);
    await open(path.join(dir, savedRelay));
    assert.equal(await q('#as-backup').inputValue(), '2');
    await q('#as-list').selectOption('2');
    await q('#as-backup').selectOption('1');
    assert.equal(await q('#as-backup').inputValue(), '0');
    await click('as-remove');
    assert.equal(await q('#as-backup').inputValue(), '0');
    await click('as-undo');
    await q('#as-list').selectOption('1');
    assert.equal(await q('#as-backup').inputValue(), '2');
    await q('#as-links').evaluate((e) => (e.open = false));
    await open(path.join(process.env.LABROOT, 'Limits', 'spare.assembly.json'));
    await q('#as-list').selectOption('1');
    await reveal('links');
    await reveal('supportOptions');
    await reveal('banks');
    await support('POD_AC 100%');
    await shot('bank');
    await field('reserveGun', '45');
    await click('as-simLoss');
    await support('POD_AC 45%');
    await click('as-undo');
    assert.equal(await q('#as-reserveGun').inputValue(), '50');
    await click('as-redo');
    assert.equal(await q('#as-reserveGun').inputValue(), '45');
    await click('as-save');
    await p.waitForTimeout(500);
    const savedBank = fs
      .readdirSync(dir)
      .find(
        (x) =>
          x.endsWith('.assembly.json') &&
          JSON.parse(fs.readFileSync(path.join(dir, x))).parts[0]?.bank?.reserve === 45,
      );
    assert.ok(savedBank);
    await open(path.join(dir, savedBank));
    await q('#as-list').selectOption('1');
    await reveal('links');
    await reveal('supportOptions');
    await reveal('banks');
    await click('as-simLoss');
    await support('POD_AC 45%');
    await shot('reserve-bank');
    await q('#as-list').selectOption('2');
    await click('as-simLoss');
    await support('POD_AC offline');
    await support('STAR_AC offline');
    await shot('offline');
    await q('#as-links').evaluate((e) => (e.open = false));
    await open(path.join(process.env.LABROOT, 'Limits', 'linkedfleet.assembly.json'));
    await q('#as-complex').evaluate((e) => (e.parentNode.open = true));
    assert.match(await q('#as-budget').innerText(), /Support sections 2 .*Backup links 1/);
    await reveal('measures');
    await q('#as-trials summary').nth(2).click();
    await reveal('measures');
    await shot('workload');
    await click('as-support');
    assert.ok(await q('#as-capacityShare').evaluate((e) => document.activeElement === e));
    await q('#as-measures').evaluate((e) => (e.open = false));
    await q('#as-links').evaluate((e) => (e.open = false));
    const armed = require(path.join(process.env.LABROOT, '../Stats467/Limits/armed.assembly.json'));
    armed.parts = armed.parts.slice(0, 2);
    const miniature = path.join(dir, 'Armed.assembly.json');
    fs.writeFileSync(miniature, JSON.stringify(armed));
    await open(miniature);
    assert.ok(!(await q('#assemblyDialog').innerText()).includes(String.fromCharCode(194, 183)));
    await q('#as-fluxPool').evaluate((e) => {
      e.closest('details').open = true;
      document.querySelector('#as-library').open = true;
    });
    assert.equal(await q('#as-fluxPool').inputValue(), '3200');
    await field('cooling', '155');
    await click('as-undo');
    assert.equal(await q('#as-cooling').inputValue(), '140');
    await q('#as-armament').evaluate((e) => e.closest('details').scrollIntoView({ block: 'start' }));
    assert.equal(await q('#as-armament').evaluate((e) => getComputedStyle(e).whiteSpace), 'pre-line');
    await shot('armed');
    assert.match(await q('#as-armament').innerText(), /POD_AC.*G1 auto/);
    if (process.env.THEME) {
      const layout = await q('#assemblyDialog').evaluate((e) => [
        e.clientWidth,
        e.scrollWidth,
        e.clientHeight,
        e.scrollHeight,
        document.documentElement.dataset.theme,
      ]);
      console.log(layout);
      assert.equal(layout[0], layout[1]);
      assert.equal(layout[4], process.env.THEME);
      assert.deepEqual(errs, []);
      return;
    }
    await field('cooling', '20');
    assert.match(await q('#as-armament').innerText(), /Above base dissipation by 60/);
    await shot('flux');
    await click('as-undo');
    assert.doesNotMatch(await q('#as-armament').innerText(), /Above base/);
    await q('#as-complex').evaluate((e) => (e.parentNode.open = true));
    await q('#as-budget').evaluate((e) => e.parentNode.scrollIntoView({ block: 'center' }));
    assert.match(await q('#as-budget').innerText(), /Fitted weapons 1 .*Shields 2/);
    await shot('budget');
    await click('as-systems');
    assert.equal(await q('#as-list').inputValue(), '2');
    await click('as-systems');
    assert.equal(await q('#as-list').inputValue(), '1');
    assert.ok(await q('#as-integrity').evaluate((e) => document.activeElement === e));
    const d = require(path.resolve('assembly-example.json')),
      rows = [];
    for (const n of [2, 12, 16, 32, 64, 128, 256]) {
      const parts = Array.from({ length: n }, (_, i) => ({
        ...d.parts[i % 2],
        key: i + 1,
        x: (i % 2 ? -1 : 1) * (145 + Math.floor(i / 16) * 100),
        y: ((i % 16) >> 1) * 260 - 910,
        group: 'Bank ' + (i >> 4),
      }));
      const f = path.join(dir, 'test.assembly.json');
      fs.writeFileSync(f, JSON.stringify({ ...d, parts }));
      const t = Date.now();
      await open(f);
      assert.equal(await count(), n);
      const start = Date.now();
      await q('#as-list').selectOption(String(n));
      await click('as-mirror');
      await click('as-undo');
      await click('as-redo');
      const row = {
        n,
        openWithWait: start - t,
        edit: Date.now() - start,
        heap: await p.evaluate(() => performance.memory.usedJSHeapSize),
      };
      rows.push(row);
      console.log(row);
      if (n === 16 || n === 256) {
        await q('#as-complex').evaluate((e) => (e.parentNode.open = true));
        await q('#as-complex').scrollIntoViewIfNeeded();
        await q('#as-budget').evaluate((e) => e.parentNode.scrollIntoView({ block: 'center' }));
        await shot('sections' + n);
        assert.equal((await q('#as-budget').innerText()).includes('Stress range'), n === 256);
        assert.ok(await q('#as-systems').isHidden());
        await click('as-outlines');
        assert.equal(await q('#as-list').inputValue(), '1');
      }
    }
    await click('as-export');
    const keep = p.getByText('Export assembly copy', { exact: true });
    if (await keep.count()) {
      await keep.click();
    }
    await q('#as-status').filter({ hasText: 'Two sections share a position' }).waitFor();
    console.log(await q('#as-status').textContent());
    await click('as-undo');
    await click('as-export');
    if (await keep.count()) {
      await keep.click();
    }
    await q('#as-status').filter({ hasText: 'Created' }).waitFor({ timeout: 30000 });
    console.log(await q('#as-status').textContent());
    fs.writeFileSync(path.join(dir, 'rows.json'), JSON.stringify(rows));
    assert.deepEqual(errs, []);
  } finally {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()));
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

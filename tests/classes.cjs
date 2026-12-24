const { revealSettings } = require('./studio-test-helpers.cjs');
const { _electron: electron } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');

(async () => {
  const root = path.resolve(__dirname, '..');
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const options = process.env.SHIPWRIGHT_EXECUTABLE
    ? { executablePath: process.env.SHIPWRIGHT_EXECUTABLE, args: [], env }
    : { args: [root], env };
  const app = await electron.launch(options);
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(10000);
    await revealSettings(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.locator('#count').filter({ hasText: '23' }).waitFor();
    const refs = JSON.parse(await fs.readFile(path.join(root, 'assets/class-references.json'), 'utf8'));
    const expected = await page.evaluate(() => window.desktop.referenceSprites());
    const dialog = page.locator('#comparisonDialog');
    for (const ref of refs) {
      await page.locator('#class').selectOption(ref.hullSize);
      await page.locator('#compareScale').click();
      await dialog.waitFor({ state: 'visible' });
      assert.match(await page.locator('#comparisonRatio').textContent(), new RegExp(ref.name));
      const measured = await dialog.evaluate((element) => {
        const ship = element.querySelector('[data-current-ship]').getBoundingClientRect();
        const reference = element.querySelector('[data-reference="1"]');
        const bounds = reference.getBoundingClientRect();
        return {
          xRatio: ship.width / bounds.width,
          yRatio: ship.height / bounds.height,
          tag: reference.tagName,
          href: reference.getAttribute('href'),
        };
      });
      assert.ok(
        Math.abs(measured.yRatio - 360 / ref.height) < 0.01,
        ref.name + ' height ratio ' + measured.yRatio,
      );
      assert.ok(
        Math.abs(measured.xRatio - 240 / ref.width) < 0.01,
        ref.name + ' width ratio ' + measured.xRatio,
      );
      if (expected[ref.hullSize]) {
        assert.equal(measured.tag, 'image');
        assert.equal(measured.href, expected[ref.hullSize]);
      } else {
        assert.equal(measured.tag, 'rect');
        assert.match(await page.locator('#scaleReferences').textContent(), /dimensions only/);
      }
      await page.locator('#closeComparison').click();
    }
    await page.locator('#class').selectOption('DESTROYER');
    await page.locator('#compareScale').click();
    await dialog.waitFor({ state: 'visible' });
    await page.locator('#referenceClass').selectOption('CRUISER');
    assert.match(await page.locator('#comparisonRatio').textContent(), /Eagle/);
    assert.equal(await page.locator('#class').inputValue(), 'DESTROYER');
    const results = path.join(root, 'test-results');
    await fs.mkdir(results, { recursive: true });
    if (process.env.SHIPWRIGHT_TEST_HIDDEN !== '1') {
      await page.screenshot({ path: path.join(results, 'class-references.png') });
    }
    await page.locator('#referenceClass').selectOption('AUTO');
    assert.match(await page.locator('#comparisonRatio').textContent(), /Hammerhead/);
    assert.equal(await page.locator('[data-slot]').count(), 23);
    assert.deepEqual(errors, []);
    console.log(
      'Five class comparisons passed; local reference images loaded:',
      Object.keys(expected).length,
    );
    await fs.writeFile(
      path.join(results, 'classes.json'),
      JSON.stringify(
        {
          passed: true,
          classes: refs.map((r) => r.hullSize),
          availableLocalImages: Object.keys(expected).length,
          automaticSelection: true,
          manualOverride: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()));
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

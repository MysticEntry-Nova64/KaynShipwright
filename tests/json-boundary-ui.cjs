const { fileAction, revealSettings } = require('./studio-test-helpers.cjs');
const { _electron: electron } = require('playwright');
const fs = require('node:fs/promises'),
  path = require('node:path'),
  assert = require('node:assert/strict');
(async () => {
  const root = path.resolve(__dirname, '..'),
    env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch(
    process.env.SHIPWRIGHT_EXECUTABLE
      ? { executablePath: process.env.SHIPWRIGHT_EXECUTABLE, args: [], env }
      : { args: [root], env },
  );
  try {
    const page = await app.firstWindow();
    await revealSettings(page);
    page.on('dialog', (d) => d.accept());
    await page.locator('[data-slot]').first().waitFor();
    const hull = JSON.parse(await fs.readFile(path.join(root, 'assets/verdant.ship'), 'utf8'));
    const image =
      'data:image/png;base64,' +
      (await fs.readFile(path.join(root, 'assets/verdant.png'))).toString('base64');
    hull.unknown = { value: 'OVERFLOW' };
    const project = { version: 1, image, hull };
    await fileAction(page, '#projectOpen');
    for (const [name, value] of [
      ['overflow.ship', hull],
      ['overflow.shipwright.json', project],
    ]) {
      const buffer = Buffer.from(JSON.stringify(value).replace('"OVERFLOW"', '1e400'));
      await page.locator('#fileInput').setInputFiles({ name, mimeType: 'application/json', buffer });
      await page.locator('#status').filter({ hasText: 'nonfinite' }).waitFor();
      assert.equal(await page.locator('#name').inputValue(), 'Verdant');
      assert.equal(await page.locator('[data-slot]').count(), 23);
    }
    await fs.writeFile(
      path.join(root, 'test-results/json-boundary-ui.json'),
      JSON.stringify(
        {
          passed: true,
          installed: !!process.env.SHIPWRIGHT_EXECUTABLE,
          checks: [
            'ordinary .ship rejects unknown nonfinite before clone',
            'project JSON rejects unknown nonfinite before publication',
            'current document survives both failures',
          ],
        },
        null,
        2,
      ),
    );
    console.log('Ordinary ship and project JSON rejection verified.');
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

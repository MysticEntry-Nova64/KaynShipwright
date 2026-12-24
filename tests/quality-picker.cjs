const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const base = path.resolve(process.env.CAPTURE || 'test-results', 'Evidence');
fs.mkdirSync(base, { recursive: true });
const dir = fs.mkdtempSync(path.join(base, 'picker-'));
console.log(dir);
(async () => {
  const exe = process.env.SHIPWRIGHT_EXECUTABLE;
  const app = await require('./quality-isolation.cjs').launch({
    ...(exe ? { executablePath: exe, args: [] } : { args: [path.resolve(__dirname, '..')] }),
    env: {
      ...process.env,
      SHIPWRIGHT_TEST_HIDDEN: '1',
      SHIPWRIGHT_USER_DATA: dir,
      SHIPWRIGHT_LOCATION_CANDIDATES: '[]',
    },
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(3500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.click('#locationLater');
    const titles = [];
    for (const [name, id] of [
      ['Ship statistics', 'ssImport'],
      ['Campaign performance', 'cpBrowse'],
    ]) {
      await p.click('#findAction');
      await p.fill('#actionQuery', name);
      await p.press('#actionQuery', 'Enter');
      await p.click('#' + id);
      const picker = p.locator('#campaignPicker');
      await picker.waitFor();
      const title = await picker.locator('h2').textContent();
      titles.push(title);
      assert.equal(await picker.locator('h2').innerText(), title.toUpperCase());
      assert.equal(await p.getByRole('dialog', { name: title, exact: true }).isVisible(), true);
      console.log(name, await picker.ariaSnapshot());
      await p.screenshot({ path: path.join(dir, id + '.png') });
      await picker.locator('button').filter({ hasText: 'Cancel' }).click();
      await picker.waitFor({ state: 'detached' });
      if (id === 'ssImport') {
        await p.click('#ssCancel');
      }
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(titles, ['Copy campaign values', 'Compare a hull']);
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

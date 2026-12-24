const assert = require('node:assert/strict');
const fs = require('node:fs');
const { _electron } = require('playwright');
async function launch(options) {
  const mode = process.env.MODE || 'off';
  assert.ok(['off', 'pass', 'visible'].includes(mode));
  assert.ok(options.env.SHIPWRIGHT_USER_DATA && options.env.SHIPWRIGHT_TEST_HIDDEN === '1');
  const app = await _electron.launch(options);
  try {
    const page = await app.firstWindow();
    const info = await app.evaluate(({ BrowserWindow, screen }, mode) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.setFocusable(false);
      if (mode !== 'visible') {
        const left = Math.min(...screen.getAllDisplays().map((d) => d.bounds.x));
        w.setPosition(Math.min(-24000, left - w.getBounds().width - 512), -24000);
      }
      if (mode === 'pass') {
        w.setIgnoreMouseEvents(true);
      }
      w.webContents.setBackgroundThrottling(false);
      w.showInactive();
      const b = w.getBounds();
      const clear = screen
        .getAllDisplays()
        .every(
          ({ bounds: d }) =>
            b.x + b.width <= d.x ||
            b.x >= d.x + d.width ||
            b.y + b.height <= d.y ||
            b.y >= d.y + d.height,
        );
      return { mode, b, clear, version: process.versions.electron, focusable: w.isFocusable() };
    }, mode);
    assert.ok(!info.focusable && (mode === 'visible' || info.clear), 'window not isolated');
    await page.waitForFunction(() => document.readyState === 'complete', null, { timeout: 15000 });
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
    );
    if (process.env.RECEIPT) {
      fs.writeFileSync(process.env.RECEIPT, JSON.stringify(info));
    }
    return app;
  } catch (e) {
    await app.evaluate(({ app }) => app.exit(1)).catch(() => {});
    throw e;
  }
}
module.exports = { launch };

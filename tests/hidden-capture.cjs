const fs = require('node:fs'),
  path = require('node:path');
const electron = require('playwright')._electron;
const launch = electron.launch.bind(electron);
electron.launch = async (options) => {
  if (!options.env.SHIPWRIGHT_USER_DATA || options.env.SHIPWRIGHT_TEST_HIDDEN !== '1') {
    throw Error('Missing isolated profile');
  }
  options.args = [
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    ...(options.args ?? []),
  ];
  const app = await launch(options),
    page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w.isVisible()) {
      throw Error('Must run hidden');
    }
    w.webContents.setBackgroundThrottling(false);
  });
  page.screenshot = async ({ path: dest }) => {
    await page.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    const bytes = Buffer.from(
      await app.evaluate(async ({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows()[0];
        const image = await w.webContents.capturePage(undefined, { stayHidden: true });
        if (w.isVisible() || image.isEmpty()) {
          throw Error('Invalid capture');
        }
        return image.toPNG().toString('base64');
      }),
      'base64',
    );
    fs.writeFileSync(dest, bytes);
    return bytes;
  };
  return app;
};

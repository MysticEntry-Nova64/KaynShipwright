// Existing workflows now reach secondary file actions through their real menu.
async function fileAction(page, id) {
  if (['#export', '#exportPackage', '#exportAll', '#exportShipsAll'].includes(id)) {
    await page.locator('#reviewExport').click();
    const scope = id.endsWith('All') ? 'all' : 'current';
    const format = id === '#export' || id === '#exportShipsAll' ? 'ship' : 'package';
    await page.locator('#exportReviewScope [value=' + scope + ']').click();
    await page.locator('#exportReviewFormat [value=' + format + ']').click();
    await page.locator('#exportReviewContinue').click();
    return;
  }
  const button = page.locator(id);
  if (!(await button.isVisible())) {
    const menu = page.locator(id === '#saveAll' ? '#moreMenu' : '#openMenu');
    if ((await menu.count()) && (await menu.getAttribute('open')) === null) {
      await menu.locator('summary').click();
    }
  }
  await button.click();
}
async function revealSettings(page) {
  await page.locator('#shipDetails').waitFor({ state: 'attached' });
  await page.addLocatorHandler(page.locator('#locationDialog'), async () =>
    page.locator('#locationLater').click(),
  );
  for (const id of ['shipDetails', 'placementControls', 'layerControls']) {
    const details = page.locator('#' + id);
    if ((await details.isVisible()) && (await details.getAttribute('open')) === null) {
      await details.locator('summary').click();
    }
  }
}
module.exports = { fileAction, revealSettings };

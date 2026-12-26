const assert = require('node:assert/strict');
const { fileAction } = require('./studio-test-helpers.cjs');
module.exports = async ({ p, q, key, shot, size, focus }) => {
  const tab = q('#inspectorToggle'),
    tools = q('#toolsToggle');
  const position = () =>
    p.evaluate(() => {
      const { x, y, width } = document.querySelector('#canvas image').getBoundingClientRect();
      return [x, y, width, document.querySelector('#canvas').clientWidth];
    });
  async function check(e, w) {
    assert.equal(await tab.getAttribute('aria-expanded'), 'false');
    assert.equal(await q('#inspector').isVisible(), false);
    for (const [name, n] of [
      ['error', e],
      ['warning', w],
    ]) {
      const badge = q('#' + name + 'Count');
      assert.equal(await badge.isVisible(), !!n);
      assert.equal(Number(await badge.textContent()), n);
      assert.equal(await q('#checks .' + name).count(), n);
    }
    await q('#reviewExport').click();
    assert.equal((await q('#exportReviewContinue').innerText()).includes('Resolve errors'), !!e);
    await q('#exportReviewClose').click();
  }
  await shot('Expanded');
  await size(1080, 720);
  const compact = await position();
  await tab.click();
  assert.ok(Math.abs((await position())[0] - compact[0]) < 0.1);
  await tab.click();
  await size(1440, 960);
  await q('#zoomIn').click();
  const before = await position(),
    zoom = await q('#zoomLabel').innerText();
  await tab.focus();
  await key('Enter');
  await check(0, 0);
  const after = await position();
  assert.ok(after[3] > before[3] + 200);
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(before[i] - after[i]) < 0.1);
  }
  assert.equal(await focus(), 'inspectorToggle');
  assert.equal(await q('#zoomLabel').innerText(), zoom);
  assert.equal(await q('#focusMount').inputValue(), 'LE01');
  await shot('Anchored');
  await key('Space');
  assert.equal(await q('#slotId').inputValue(), 'LE01');
  await q('#fit').click();
  await tab.click();
  await shot('Closed');
  await q('#fit').click();
  const fitted = await position();
  assert.ok(Math.abs(fitted[0] + fitted[2] / 2 - fitted[3] / 2) < 1);
  console.log('Anchor, collapsed, Fit', before, after, fitted);
  await shot('Fit');
  await key('Control+f');
  await q('#actionQuery').fill('inspector');
  await key('Enter');
  assert.equal(await focus(), 'inspector');
  await q('#forward').fill('600');
  await q('#forward').press('Tab');
  await tab.click();
  await check(0, 1);
  await shot('Warning');
  await q('#undo').click();
  await check(0, 0);
  await q('#redo').click();
  await check(0, 1);
  await tools.click();
  await check(0, 1);
  assert.ok(await tab.isVisible());
  await tab.click();
  await q('#hullId').fill('bad id');
  await q('#hullId').press('Tab');
  await tools.click();
  await tab.click();
  await check(1, 1);
  await q('#workspaceState').filter({ hasText: 'check each design' }).waitFor();
  assert.match(await tab.ariaSnapshot(), /Show inspector/);
  assert.equal(await q('#issueSummary').textContent(), '1 error, 1 warning');
  await shot('Mixed');
  await p.emulateMedia({ forcedColors: 'active' });
  await shot('Contrast');
  await p.emulateMedia({ forcedColors: 'none' });
  await size(1080, 720);
  await shot('Compact');
  await fileAction(p, '#example');
  await q('[data-drop-index="1"].active').waitFor();
  await check(0, 0);
  await q('[data-drop-index="0"]').click();
  await check(1, 1);
  await tab.click();
  await q('#forward').fill('0');
  await q('#forward').press('Tab');
  await tab.click();
  await check(1, 0);
  await shot('Error');
  await q('#undo').click();
  await check(1, 1);
  await q('#undo').click();
  await check(0, 1);
  await q('#undo').click();
  await check(0, 0);
  await q('#workspaceState').filter({ hasText: 'up to date' }).waitFor();
  await q('#focusTool').selectOption('engines');
  await tab.click();
  assert.ok(await q('#geometryInspector').isVisible());
  await q('#focusTool').selectOption('weapons');
  await size(1440, 960);
  const times = await p.evaluate(async () => {
    const tab = document.querySelector('#inspectorToggle'),
      times = [];
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      tab.click();
      document.querySelector('#canvas image').getBoundingClientRect();
      times.push(performance.now() - start);
    }
    return times.sort((a, b) => a - b);
  });
  console.log('20 toggles sync layout ms median/max', times[10], times[19]);
};

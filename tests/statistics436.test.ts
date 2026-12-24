import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classes, templates, profile, statsError, limitFor, sizeOf } from '../src/statistics.ts';
import { parseProject } from '../src/core.ts';
import { issue } from '../src/loadouts.ts';
import { differences, refreshed } from '../src/assembly-sync.ts';
import { performanceFor } from '../src/performance.ts';
const get = () => parseProject(readFileSync('tests/legacy436.json', 'utf8'));
for (const size of classes) {
  test('4.36 ' + size + ' export and flux limits', async () => {
    const p = get(),
      v = p.variants!,
      b = templates[size].values;
    const a = v.entries[1];
    p.statistics = profile(b);
    p.hull.hullSize = size;
    v.budget = b['ordnance points'];
    a.vents = 8;
    const before = JSON.stringify(p);
    const { compile } = await import('../assembly-export.cjs');
    const build = () => compile({ version: 1, base: p, effects: false, parts: [], name: 'Test' });
    const { ns, files } = await build();
    assert.equal(JSON.parse(files.get('data/hulls/' + ns + '_hull.ship')).hullSize, size);
    const [head, row] = files
      .get('data/hulls/ship_data.csv')
      .split('\n')
      .map((x: string) => x.split(','));
    for (const [k, value] of Object.entries(p.statistics)) {
      assert.equal(+row[head.indexOf(k)], value);
    }
    assert.equal(JSON.stringify(p), before);
    assert.equal(performanceFor(p, v, 1).turn, b['max turn rate'] * 1.5);
    v.budget = 9999;
    a.vents = limitFor(p);
    assert.equal(issue(p, v), undefined);
    a.vents++;
    assert.match(issue(p, v)!, /Vents/);
    await assert.rejects(build());
    a.vents = 0;
    v.budget = 1;
    await assert.rejects(build(), /exceeds/);
    v.budget = 9999;
    p.statistics.mass = 0;
    await assert.rejects(build(), /mass/);
  });
}
test('Legacy profile stays cruiser until opted in and assembly review preserves originals', () => {
  const p = get();
  p.hull.hullSize = 'DESTROYER';
  assert.equal(sizeOf(p), 'CRUISER');
  const next = structuredClone(p);
  next.statistics = profile(templates.DESTROYER.values);
  assert.deepEqual(differences(p, next), ['ship statistics']);
  const updated = refreshed({ base: p, parts: [] }, 0, next);
  assert.equal(sizeOf(updated.base), 'DESTROYER');
  assert.equal(p.statistics, undefined);
  assert.deepEqual(parseProject(JSON.stringify(next)), next);
  next.statistics['min crew'] = 5000;
  assert.match(statsError(next)!, /crew/);
  next.statistics.mass = NaN;
  assert.throws(() => parseProject(JSON.stringify(next)));
});

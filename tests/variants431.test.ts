import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initial, reviewFits, issue, variantPlan, shape } from '../src/loadouts.ts';
import { addDock } from '../src/docks.ts';
import { equipment } from '../src/equipment.ts';
const require = createRequire(import.meta.url),
  { compile } = require('../assembly-export.cjs');
const sample = () => {
  const d = structuredClone(require('../assembly-example.json')),
    p = d.base;
  addDock(p, [0, 4]);
  p.flightDeck = { capacity: 1, fitted: ['broadsword_wing'] };
  p.variants = initial(p);
  const v = p.variants;
  v.entries.push({ ...structuredClone(v.entries[0]), name: 'Second', wings: ['talon_wing'] });
  return d;
};
test('431 all variants share a ceiling, including inactive overspend, never silently stretch a fixed budget', async () => {
  const d = sample(),
    p = d.base,
    v = p.variants;
  v.active = 1;
  v.budget = 7;
  assert.match(issue(p, v)!, /Standard exceeds.*1 OP/);
  await assert.rejects(compile(d), /exceeds/);
  v.budget = 2;
  v.entries[0].wings = [''];
  const { ns, files } = await compile(d);
  const [head, row] = require('../native/defense.cjs').tableRows(files.get('data/hulls/ship_data.csv'));
  assert.equal(row[head.indexOf('ordnance points')], '2');
  assert.deepEqual(JSON.parse(files.get('data/variants/' + ns + '_hull_Trial.variant')).wings, [
    'talon_wing',
  ]);
  assert.equal(JSON.parse(files.get('data/variants/' + ns + '_hull_Loadout1.variant')).wings, undefined);
});
test('431 default wings, independent fitting, stale deck and unknown choices', () => {
  const p = sample().base,
    v = p.variants;
  assert.equal(variantPlan(p)!.op, 8);
  assert.equal(reviewFits(p, v.entries[1]).op, 2);
  v.entries[1].wings = ['other'];
  assert.throws(() => variantPlan(p), /wing/);
  v.entries[1].wings = [];
  assert.throws(() => variantPlan(p), /wing/);
  delete v.entries[1].wings;
  assert.equal(reviewFits(p, v.entries[1]).op, 8);
  for (const x of [-1, 0.5, NaN, 10000]) {
    v.budget = x;
    assert(shape(v));
  }
});
test('431 retain established entries, exclude fighter and system records', () => {
  assert(Object.hasOwn(equipment, 'irpulse'));
  assert(!Object.hasOwn(equipment, 'irpulse_fighter'));
  for (const [id, spec] of Object.entries(require('../stock430.json'))) {
    assert.deepEqual(equipment[id], spec);
  }
});

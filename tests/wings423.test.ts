import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { assign, loadout, flightExport, deckError } from '../src/wings.ts';
import { parseProject, toShip } from '../src/core.ts';
import { addDock } from '../src/docks.ts';
const require = createRequire(import.meta.url),
  { compile } = require('../assembly-export.cjs');
const sample = () => {
  const a = structuredClone(require('../assembly-example.json'));
  addDock(a.base, [0, 0]);
  return a;
};
const m = 'mining_drone_wing',
  t = 'talon_wing',
  b = 'borer_wing';
test('4.22 project stays unchanged until customized', () => {
  const p = sample().base;
  p.flightDeck = { capacity: 3, wing: t };
  const before = structuredClone(p);
  assert.deepEqual(loadout(p).slots, [t, t, t]);
  assert.deepEqual(p, before);
});
test('Built-ins lead and gaps survive save and export', async () => {
  for (const [ids, n] of [
    [[m, t, b], 1],
    [[m, '', b], 1],
    [[t, b], 2],
    [[b, b, t], 0],
    [['', ''], 0],
  ] as [string[], number][]) {
    const a = sample();
    assign(a.base, ids, n);
    const p = parseProject(JSON.stringify(a.base));
    assert.deepEqual(loadout(p).slots, ids);
    assert.deepEqual(toShip(p).builtInWings ?? [], ids.slice(0, n));
    const { files, ns } = await compile(a),
      h = JSON.parse(files.get('data/hulls/' + ns + '_hull.ship')),
      v = JSON.parse(files.get('data/variants/' + ns + '_hull_Trial.variant'));
    assert.deepEqual(h.builtInWings ?? [], ids.slice(0, n));
    assert.deepEqual(v.wings ?? [], ids.slice(n).some(Boolean) ? ids.slice(n) : []);
  }
});
test('Reject incompatible slots while keeping imported IDs in layout', async () => {
  assert.ok(deckError({ capacity: 2, fitted: [''] }, []));
  assert.ok(deckError({ capacity: 1, fitted: [] }, ['']));
  assert.ok(deckError({ capacity: 1, fitted: ['invalid'] }));
  const a = sample();
  assign(a.base, ['custom_wing'], 1);
  assert.deepEqual(toShip(a.base).builtInWings, ['custom_wing']);
  await assert.rejects(compile(a), /stock wings/);
});
test('Charge only fitted OP and handle every permitted capacity', () => {
  const p = sample().base;
  for (let n = 0; n <= 6; n++) {
    for (let k = 0; k <= n; k++) {
      assign(p, Array(n).fill('trident_wing'), k);
      assert.equal(flightExport(p).op, 20 * (n - k));
      assert.equal(loadout(parseProject(JSON.stringify(p))).fixed.length, k);
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { docks, moveDockPoint, addDock, deckError } from '../src/docks.ts';
import { parseProject, toShip } from '../src/core.ts';
const require = createRequire(import.meta.url),
  { compile } = require('../assembly-export.cjs');
const sample = () => structuredClone(require('../assembly-example.json'));
test('Deck translation preserves offsets and independent port editing', () => {
  const p = sample().base,
    b = addDock(p, [5, 6]);
  b.locations.push(10, -6, 20, 50);
  moveDockPoint(b, 0, [10, 20]);
  assert.deepEqual(b.locations, [10, 20, 15, 8, 25, 64]);
  moveDockPoint(b, 2, [0, -6]);
  assert.deepEqual(b.locations, [10, 20, 15, 8, 0, -6]);
  assert.notEqual(addDock(p, [2, 4]).id, b.id);
  assert.throws(() => moveDockPoint(b, 4, [0, 0]));
  assert.equal(docks(p).length, 2);
});
test('Assembly keeps bay geometry, capacity and wing IDs independently', async () => {
  const a = sample(),
    p = a.base;
  const b = addDock(p, [0, 0]);
  b.locations.push(10, 20, 10, -20);
  p.flightDeck = { capacity: 2, wing: 'mining_drone_wing' };
  const re = parseProject(JSON.stringify(p));
  assert.deepEqual(re.flightDeck, p.flightDeck);
  assert.equal(toShip(re).flightDeck, undefined);
  const { files, ns } = await compile(a);
  const hull = JSON.parse(files.get('data/hulls/' + ns + '_hull.ship'));
  assert.deepEqual(
    hull.weaponSlots.find((s) => s.id === b.id),
    b,
  );
  assert.equal(hull.weaponSlots.filter((s) => s.type === 'STATION_MODULE').length, 2);
  assert.deepEqual(JSON.parse(files.get('data/variants/' + ns + '_hull_Trial.variant')).wings, [
    'mining_drone_wing',
    'mining_drone_wing',
  ]);
  const [header, row] = files.get('data/hulls/ship_data.csv').split('\n');
  assert.equal(row.split(',')[header.split(',').indexOf('fighter bays')], '2');
});
test('No accidental conversion of empty decks and invalid launch capacity', async () => {
  const a = sample();
  assert.equal(deckError(undefined), undefined);
  for (const capacity of [-1, 0.2, 7, NaN]) {
    assert.ok(deckError({ capacity, wing: '' }));
  }
  assert.ok(deckError({ capacity: 2, wing: 'unknown' }));
  a.base.flightDeck = { capacity: 1, wing: '' };
  await assert.rejects(compile(a), /physical launch bay/);
  addDock(a.base, [0, 0]);
  const { files, ns } = await compile(a);
  assert.equal(JSON.parse(files.get('data/variants/' + ns + '_hull_Trial.variant')).wings, undefined);
  a.parts[0].project.flightDeck = { capacity: 1, wing: '' };
  addDock(a.parts[0].project, [0, 0]);
  await assert.rejects(compile(a), /base hull/);
});

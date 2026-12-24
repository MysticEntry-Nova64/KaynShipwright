import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { outlineErrors } from '../src/geometry.ts';
const require = createRequire(import.meta.url);
const { compareSkin } = require('../native/skin-diff.cjs');
test('Source comparisons keep zero, false, ignored empty operations and shared base unchanged', () => {
  const base = { weaponSlots: [{ id: 'one', type: 'old' }], engineSlots: [{ style: 'A' }] },
    csv = { 'fighter bays': '1', 'fleet pts': '10' };
  const skin = {
    fleetPoints: 10,
    fighterBays: 0,
    removeEngineSlots: [],
    incompatibleWithBaseHull: false,
    weaponSlotChanges: { one: { type: 'new' } },
    engineSlotChanges: { 0: { style: 'B' } },
  };
  const before = JSON.stringify([base, csv, skin]),
    { rows, notes } = compareSkin(base, csv, skin);
  const get = (k: string) => rows.find((x: any) => x.key === k);
  assert.equal(get('fleetPoints').changed, false);
  assert.equal(get('fighterBays').after, '0');
  assert.equal(get('incompatibleWithBaseHull').after, 'false');
  assert.equal(get('removeEngineSlots'), undefined);
  assert.equal(get('weaponSlotChanges').before, 'old');
  assert.equal(get('engineSlotChanges').before, 'A');
  assert.deepEqual(notes, []);
  assert.equal(before, JSON.stringify([base, csv, skin]));
});
test('Missing and ambiguous targets are explicitly unresolved', () => {
  const { notes, rows } = compareSkin(
    { weaponSlots: [{ id: 'x' }, { id: 'x' }] },
    {},
    { removeWeaponSlots: ['x', 'y'] },
  );
  assert.equal(notes.length, 2);
  assert(rows.every((x: any) => x.before === 'Unresolved'));
});
test('Diagnostic mode shares polygon rules with the importer', () => {
  const points = [0, 0, 10, 10, 10, 0, 0, 10],
    ids: number[][] = [];
  assert.deepEqual(
    outlineErrors(points),
    outlineErrors(points, (i, j) => ids.push([i, j])),
  );
  assert.deepEqual(ids, [[1, 3]]);
  assert.deepEqual(outlineErrors([0, 0, 0, 10, 10, 10, 10, 0]), []);
});

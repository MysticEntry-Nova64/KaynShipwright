import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fromShip, parseProject, validate, toShip } from '../src/core.ts';

const design = () =>
  fromShip(
    JSON.parse(fs.readFileSync(new URL('../assets/verdant.ship', import.meta.url), 'utf8')),
    'data:image/png;base64,AA==',
  );
for (const [label, change, reason] of [
  ['non-text name', { hullName: 123 }, /hull name/i],
  ['invalid weapon mapping', { builtInWeapons: { mount: 42 } }, /built.in weapon/i],
  ['array mapping', { builtInWeapons: [] }, /built.in weapon/i],
  ['nested invalid id', { weaponSlots: [{ id: { toString: 0 } }] }, /mount ID/i],
  [
    'non-text engine style',
    { engineSlots: [{ location: [1, 2], angle: 0, width: 1, length: 1, style: {} }] },
    /engineSlots/,
  ],
] as const) {
  test('untrusted hull: ' + label, () => {
    const project = design();
    Object.assign(project.hull, change);
    assert.match(validate(project).errors.join(' '), reason);
    assert.throws(() => parseProject(JSON.stringify(project)), reason);
    assert.throws(() => toShip(project), reason);
  });
}
test('extension records survive parsing, export and a second read without sharing objects', () => {
  const project = design();
  project.hull.builtInWeapons = { unrecognized_mod_mount: 'external_weapon' };
  project.hull.extension = { nested: [0, null, 'mod'] };
  const reopened = parseProject(JSON.stringify(project));
  const exported = toShip(reopened);
  assert.deepEqual(exported, project.hull);
  assert.notEqual(exported.extension, reopened.hull.extension);
  assert.deepEqual(parseProject(JSON.stringify(reopened)), project);
});
test('malformed project envelope is reported before inspecting system metadata', () => {
  for (const hull of [null, 5, [], 'invalid']) {
    const raw = { version: 1, hull, specialDefense: { id: { toString: null } } };
    assert.match(validate(raw).errors.join(' '), /version\/hull/);
  }
});

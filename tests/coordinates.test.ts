import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fromShip, parseProject, toShip, toGame, toScreen, validate } from '../src/core.ts';

const design = () =>
  fromShip(
    JSON.parse(readFileSync(new URL('../assets/verdant.ship', import.meta.url), 'utf8')),
    'data:image/png;base64,AA==',
  );

test('reject sparse coordinates before JSON can change missing values to null', () => {
  for (const field of ['center', 'shieldCenter', 'locations', 'location', 'bounds']) {
    const project = design();
    const hull = project.hull;
    const owner =
      field === 'locations' ? hull.weaponSlots[0] : field === 'location' ? hull.engineSlots[0] : hull;
    delete owner[field][1];
    assert.ok(validate(project).errors.length, field);
    assert.throws(() => toShip(project), undefined, field);
  }
});
test('legacy adapters reject incomplete or nonfinite coordinate pairs', () => {
  const project = design();
  for (const point of [
    [],
    [1],
    [1, 2, 3],
    [1, '2'],
    [1, null],
    [1, Infinity],
    [1, NaN],
    [1, 2, 3, NaN],
  ]) {
    assert.throws(() => toScreen(project, point), /coordinate/);
    assert.throws(() => toGame(project, point), /coordinate/);
  }
});
test('import validates the entire grouped slot and preserves unknown data', () => {
  const project = design();
  const slot = project.hull.weaponSlots[0];
  slot.locations = [12, -10, 4, 7];
  slot.extra = { original: true };
  const imported = parseProject(JSON.stringify(project));
  assert.deepEqual(toShip(imported).weaponSlots[0], slot);
  assert.deepEqual(toScreen(imported, slot.locations), toScreen(imported, [12, -10]));
  for (const invalid of [[1, 2, 3], [1, 2, 3, null], [1, 2, '4', 7], Array(8194).fill(0)]) {
    slot.locations = invalid;
    assert.throws(() => parseProject(JSON.stringify(project)), /coordinates/);
  }
});

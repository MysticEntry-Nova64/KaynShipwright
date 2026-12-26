import test from 'node:test';
import assert from 'node:assert/strict';
import { pathState, polarTarget } from '../src/path-model.ts';
const mount = {
  bow: 0,
  left: 0,
  gap: 110,
  range: 100,
  arc: 10,
  angle: 0,
  outside: false,
  beyond: true,
  problem: null,
} as Parameters<typeof pathState>[0];
const plan = { forward: 110, port: 0, rows: [], mixed: false };
test('circle tangency and near miss', () => {
  assert.equal(pathState(mount, plan, 10, null).rim, true);
  assert.equal(pathState(mount, plan, 9, null).rim, false);
  assert.equal(pathState({ ...mount, angle: 180, outside: true }, plan, 10, null).rim, false);
});
test('ignore obstructions beyond target surface', () => {
  assert.equal(pathState(mount, plan, 20, { forward: 100, port: 0, radius: 5 }).crosses, false);
  assert.equal(pathState(mount, plan, 20, { forward: 60, port: 0, radius: 5 }).crosses, true);
});
test('bearing and port conventions', () => {
  assert.deepEqual(polarTarget(0, 100), { distance: 100, bearing: 90 });
  assert.equal(polarTarget(0, -100).bearing, -90);
});

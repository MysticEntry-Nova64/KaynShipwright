import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  fromShip,
  toShip,
  toScreen,
  toGame,
  mirror,
  validate,
  parseProject,
  resize,
  History,
} from '../src/core.ts';
const hull = JSON.parse(fs.readFileSync(new URL('../assets/verdant.ship', import.meta.url), 'utf8'));
const make = () => fromShip(hull, 'data:image/png;base64,AA==');
test('Verdant round trip preserves all 23 mounts and unknown hull fields', () =>
  assert.deepEqual(toShip(make()), hull));
test('game coordinates: forward is up, port is left; inverse is exact', () => {
  const p = make();
  assert.deepEqual(toScreen(p, [30, 20]), [100, 150]);
  assert.deepEqual(toGame(p, [100, 150]), [30, 20]);
});
test('mirror reflects across centreline and reverses angle with unique ID', () => {
  const p = make();
  const m = mirror(p, p.hull.weaponSlots[5]);
  assert.equal(m.locations[1], -p.hull.weaponSlots[5].locations[1]);
  assert.equal(m.angle, 90);
  assert.ok(!p.hull.weaponSlots.some((x) => x.id === m.id));
});
test('invalid duplicate IDs and arcs block export', () => {
  const p = make();
  p.hull.weaponSlots[1].id = p.hull.weaponSlots[0].id;
  p.hull.weaponSlots[1].arc = 400;
  assert.ok(validate(p).errors.length >= 2);
  assert.throws(() => toShip(p));
});
test('resizing scales weapons engines shields and outline', () => {
  const p = make();
  resize(p, 2);
  assert.equal(p.hull.width, 480);
  assert.equal(p.hull.weaponSlots[0].locations[0], hull.weaponSlots[0].locations[0] * 2);
  assert.equal(p.hull.engineSlots[0].width, 17.5);
  assert.equal(p.hull.shieldRadius, 360);
});
test('project rejects unsupported versions and malformed mounts', () => {
  assert.throws(() => parseProject('{"version":99}'));
  const p = make();
  (p.hull.weaponSlots[0] as any).locations = null;
  assert.throws(() => parseProject(JSON.stringify(p)));
});
test('history restores edits and clears redo after a new edit', () => {
  const h = new History(make());
  const p = make();
  p.hull.hullName = 'Edited';
  h.push(p);
  assert.equal(h.undo()!.hull.hullName, 'Verdant');
  assert.equal(h.redo()!.hull.hullName, 'Edited');
  h.undo();
  p.hull.hullName = 'Other';
  h.push(p);
  assert.equal(h.redo(), null);
});

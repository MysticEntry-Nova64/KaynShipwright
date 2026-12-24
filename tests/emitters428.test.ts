import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { emitterIssue, emitters, makeEmitter } from '../src/emitters.ts';
import { mirror, toShip, parseProject } from '../src/core.ts';
import { readSystems, systemFields } from '../src/systems.ts';
const require = createRequire(import.meta.url),
  { compile } = require('../assembly-export.cjs');
const sample = () => structuredClone(require('../assembly-example.json'));
test('428 preserve attachment geometry through save, mirror, reopen and standalone export', async () => {
  const d = sample(),
    p = d.base;
  const first = makeEmitter(p, [17, 23]);
  first.angle = 42;
  p.hull.weaponSlots.push(first);
  p.hull.weaponSlots.push(mirror(p, first));
  assert.deepEqual(emitters(p)[1].locations, [17, -23]);
  assert.equal(emitters(p)[1].angle, -42);
  p.systemId = 'canister_flak';
  const original = JSON.stringify(d);
  const copy = parseProject(JSON.stringify(p));
  assert.deepEqual(emitters(copy), emitters(p));
  const { files, ns } = await compile(d);
  const ship = JSON.parse(files.get('data/hulls/' + ns + '_hull.ship'));
  assert.deepEqual(
    ship.weaponSlots.filter((s: any) => s.type === 'SYSTEM'),
    emitters(p),
  );
  assert.equal(ship.weaponSlots.filter((s: any) => s.type === 'STATION_MODULE').length, d.parts.length);
  assert.deepEqual(toShip(copy).weaponSlots, toShip(p).weaponSlots);
  assert.equal(JSON.stringify(d), original);
});
test('428 flak restrictions apply to standalone export, not editing layout', async () => {
  const d = sample(),
    p = d.base;
  p.systemId = 'canister_flak';
  assert.match(emitterIssue(p)!, /Add a system emitter/);
  await assert.rejects(compile(d), /Add a system emitter/);
  const slot = makeEmitter(p, [1, 3]);
  p.hull.weaponSlots.push(slot);
  p.hull.weaponSlots.push(makeEmitter(p, [1, 3]));
  await assert.rejects(compile(d), /overlapping/);
  p.hull.weaponSlots.pop();
  slot.mount = 'TURRET';
  await assert.rejects(compile(d), /hidden/);
  slot.mount = 'HIDDEN';
  slot.id = 'VANE_1';
  p.hull.weaponSlots = p.hull.weaponSlots.filter((s: any) => s.type === 'SYSTEM');
  await assert.rejects(compile(d), /conflicts/);
  slot.id = 'SYS_1';
  p.specialDefense = { id: 'canister_flak' };
  delete p.defense;
  await assert.rejects(compile(d), /only one/);
  delete p.systemId;
  d.parts[0].project.hull.weaponSlots.push(makeEmitter(d.parts[0].project, [5, 6]));
  await assert.rejects(compile(d), /Section system emitters/);
});
test('428 import and map both roles without conflating them', () => {
  for (const mode of ['primary', 'secondary']) {
    const p: any =
      mode === 'primary' ? { systemId: 'canister_flak' } : { specialDefense: { id: 'canister_flak' } };
    const row: any = systemFields(p),
      q = {};
    readSystems(q, (k) => row[k] || '');
    assert.deepEqual(q, p);
  }
});

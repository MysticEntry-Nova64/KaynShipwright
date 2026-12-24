import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { addDish, moveBinding, dishes, attachmentIssue } from '../src/attachments.ts';
import { mirror, parseProject } from '../src/core.ts';
import { differences } from '../src/assembly-sync.ts';
const require = createRequire(import.meta.url),
  { compile } = require('../assembly-export.cjs');
const sample = () => structuredClone(require('../assembly-example.json'));
test('429 mirror, rename and save retain the native binding without aliasing', () => {
  const p = sample().base;
  const a = addDish(p, [20, 10]),
    b = mirror(p, a);
  moveBinding(p, a.id, b.id, true);
  p.hull.weaponSlots.push(b);
  moveBinding(p, a.id, 'NEW');
  a.id = 'NEW';
  const saved = parseProject(JSON.stringify(p));
  assert.deepEqual(
    dishes(saved).map((s) => s.locations),
    [
      [20, 10],
      [20, -10],
    ],
  );
  assert.equal(saved.hull.builtInWeapons.NEW, 'lidardish');
  moveBinding(p, b.id);
  assert.equal(dishes(p).length, 1);
  assert.equal(dishes(saved).length, 2);
});
test('429 standalone detects missing, overlapping, malformed, disconnected or child dishes', async () => {
  const d = sample(),
    p = d.base;
  p.systemId = 'lidararray';
  await assert.rejects(compile(d), /Add a Lidar/);
  const a = addDish(p, [8, 10]),
    b = addDish(p, [8, 10]);
  await assert.rejects(compile(d), /overlapping/);
  b.locations = [8, -10];
  a.arc = 20;
  await assert.rejects(compile(d), /360/);
  a.arc = 360;
  p.hull.builtInWeapons.ghost = 'lidardish';
  assert.match(attachmentIssue(p)!, /lost/);
  delete p.hull.builtInWeapons.ghost;
  addDish(d.parts[0].project, [5, 6]);
  await assert.rejects(compile(d), /base hull/);
});
test('429 optional fitting is explicit, sync-aware and rejects stale slot IDs', async () => {
  const d = sample(),
    p = d.base;
  p.systemId = 'lidararray';
  addDish(p, [7, 3]);
  const before = structuredClone(p);
  p.lidarTrialId = 'TRIAL';
  assert.deepEqual(differences(before, p), ['trial fitting']);
  await assert.rejects(compile(d), /trial fitting/);
  p.hull.weaponSlots.push({
    id: 'TRIAL',
    type: 'BALLISTIC',
    size: 'SMALL',
    mount: 'HARDPOINT',
    angle: 0,
    arc: 10,
    locations: [2, 0],
  });
  for (const enabled of [true, false]) {
    if (!enabled) {
      delete p.lidarTrialId;
    }
    const { files, ns } = await compile(d);
    const ship = JSON.parse(files.get('data/hulls/' + ns + '_hull.ship'));
    assert.equal(ship.builtInWeapons.DISH_1, 'lidardish');
    assert.equal(
      ship.weaponSlots.some((s: any) => s.id === 'TRIAL'),
      enabled,
    );
  }
});

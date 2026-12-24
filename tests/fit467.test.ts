import test from 'node:test';
import assert from 'node:assert/strict';
import { armament } from '../src/component-fit.ts';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
test('fitting follows active group, detects incompatible slot and remains read only', () => {
  const p = structuredClone(req('../assembly-example.json').parts[0].project);
  assert.match(armament(p), /No fitted/);
  p.hull.weaponSlots = [{ id: 'P', mount: 'TURRET', size: 'SMALL', type: 'BALLISTIC', arc: 120 }];
  p.variants = {
    active: 1,
    entries: [
      { fits: [] },
      { name: 'Deck', fits: [{ slot: 'P', item: 'lightac', group: 1 }], groups: [{}, { auto: true }] },
    ],
  };
  assert.match(armament(p, 50), /Above base dissipation by 30/);
  assert.doesNotMatch(armament(p, 80), /Above base/);
  const before = structuredClone(p);
  assert.match(armament(p), /turret 120.*G2 auto/);
  assert.deepEqual(p, before);
  p.variants.entries[1].groups[1].auto = false;
  assert.match(armament(p), /G2 manual/);
  p.hull.weaponSlots = [];
  assert.match(armament(p), /incompatible/);
});

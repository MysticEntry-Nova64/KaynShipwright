import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { performanceFor, performanceRows } from '../src/performance.ts';
import { initial } from '../src/loadouts.ts';
import { unfoldSeconds } from '../src/effective-shield.ts';
const require = createRequire(import.meta.url);
function fixture() {
  const p = structuredClone(require('../assembly-example.json')).base;
  p.defense = { type: 'OMNI', arc: 180, efficiency: 1, upkeep: 0.4 };
  p.hull.shieldRadius = 211;
  const v = initial(p),
    a = v.entries[0];
  a.fits = [];
  a.vents = 12;
  a.capacitors = 8;
  v.builtIns = ['reinforcedhull'];
  a.permaMods = ['auxiliarythrusters'];
  a.hullMods = ['hardenedshieldemitter'];
  a.sMods = ['extendedshieldemitter'];
  return { p, v, a };
}
test('435 bare template, shared hull, draft and sustained motion', () => {
  const { p, v } = fixture(),
    saved = structuredClone(v);
  const b = performanceFor(p, v, -1),
    s = performanceFor(p, v, 0);
  assert.deepEqual(
    [b.hp, b.armor, b.flux, b.dissipation, b.turn, b.zero, b.arc],
    [16000, 700, 9000, 350, 10, 20, 180],
  );
  assert.deepEqual(
    [s.hp, s.armor, s.flux, s.dissipation, s.turn, s.zero, s.arc, s.damage],
    [22400, 700, 10600, 470, 15, 25, 300, 80],
  );
  assert.deepEqual(v, saved);
  assert.equal(p.variants, undefined);
});
test('435 invalid defenses never produce effective coverage and no defense has no deployment', () => {
  const { p, v } = fixture();
  delete p.defense;
  assert.equal(performanceFor(p, v, 0).open, undefined);
  p.defense = { type: 'OMNI', arc: 361, efficiency: 1, upkeep: 0.4 };
  assert(performanceFor(p, v, 0).warning);
  assert.equal(performanceFor(p, v, 0).arc, undefined);
});
test('435 radius, modifier, arc and shield type drive timing', () => {
  assert(Math.abs(unfoldSeconds(211, { arc: 360, type: 'FRONT', speed: 2 }) - 3.3143804) < 0.00001);
  assert(Math.abs(unfoldSeconds(320, { arc: 180, type: 'OMNI', speed: 1 }) - 10.053097) < 0.00001);
});
test('435 comparisons remain independent during repeated swaps', () => {
  const { p, v, a } = fixture();
  v.entries.push({ ...a, name: 'Other', hullMods: ['heavyarmor'], permaMods: [], sMods: [] });
  const saved = structuredClone(v);
  for (let i = 0; i < 200; i++) {
    const { values } = performanceRows(p, v, i % 2, 1 - (i % 2));
    assert.equal(values[i % 2].armor, 700);
    assert.equal(values[1 - (i % 2)].armor, 1100);
  }
  assert.deepEqual(v, saved);
});

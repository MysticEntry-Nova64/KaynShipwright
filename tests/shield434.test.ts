import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveShield } from '../src/effective-shield.ts';
import { createRequire } from 'node:module';
import { initial } from '../src/loadouts.ts';
const require = createRequire(import.meta.url);
function fixture() {
  const p = structuredClone(require('../assembly-example.json')).base;
  p.defense = { type: 'FRONT', arc: 245, efficiency: 1, upkeep: 0.4 };
  p.hull.shieldRadius = 211;
  p.variants = initial(p);
  return { p, a: p.variants.entries[0] };
}
test('434 add coverage before Omni conversion, preserve fractional precision and cap after modifiers', () => {
  const { p, a } = fixture();
  a.hullMods = ['adaptiveshields', 'extendedshieldemitter'];
  assert.equal(effectiveShield(p)?.arc, 213.5);
  a.hullMods.reverse();
  assert.equal(effectiveShield(p)?.arc, 213.5);
  p.defense.arc = 360;
  assert.equal(effectiveShield(p)?.arc, 294);
  a.sMods = ['extendedshieldemitter'];
  a.hullMods = ['adaptiveshields'];
  assert.equal(effectiveShield(p)?.arc, 336);
});
test('434 front conversion doubles base only and combines mitigation multiplicatively', () => {
  const { p, a } = fixture();
  p.defense.type = 'OMNI';
  p.defense.arc = 123;
  a.hullMods = ['extendedshieldemitter', 'advancedshieldemitter', 'hardenedshieldemitter'];
  a.sMods = ['frontemitter'];
  const out = effectiveShield(p)!;
  assert.deepEqual([out.type, out.arc, out.damage, out.speed], ['FRONT', 306, 76, 2]);
  p.defense.arc = 245;
  assert.equal(effectiveShield(p)?.arc, 360);
});
test('434 no shield, stale variant and no modifiers give honest fallback', () => {
  const { p, a } = fixture();
  assert.equal(effectiveShield(p)?.changed, false);
  a.hullMods = ['frontemitter'];
  assert(effectiveShield(p)?.error);
  assert.equal(effectiveShield(p)?.arc, 245);
  delete p.defense;
  assert.equal(effectiveShield(p), undefined);
});
test('434 preview independent of project and flight selection', () => {
  const { p, a } = fixture();
  p.variants.entries.push({ ...a, name: 'Other', sMods: ['advancedshieldemitter'] });
  const saved = structuredClone(p);
  for (let i = 0; i < 1000; i++) {
    assert.equal(effectiveShield(p, i % 2)?.speed, i % 2 ? 3 : 1);
  }
  assert.deepEqual(p, saved);
});

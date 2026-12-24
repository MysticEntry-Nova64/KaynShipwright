import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initial, reviewFits, issue, shape, variantPlan } from '../src/loadouts.ts';
import { shieldReason, shieldMods } from '../src/shield-mods.ts';
import { setEmitter } from '../src/defense.ts';
import { validate } from '../src/core.ts';
const require = createRequire(import.meta.url),
  { compile } = require('../assembly-export.cjs');
function fixture(type: string) {
  const d = structuredClone(require('../assembly-example.json')),
    p = d.base;
  setEmitter(p, type);
  p.variants = initial(p);
  return { p, d, v: p.variants, a: p.variants.entries[0] };
}
test('433 shield prerequisites, conversion direction and phase negatives', () => {
  for (const id of shieldMods.keys()) {
    for (const type of ['', 'FRONT', 'OMNI']) {
      const { p, v, a } = fixture(type);
      a.hullMods = [id];
      const ok =
        !!type &&
        !((id === 'adaptiveshields' && type === 'OMNI') || (id === 'frontemitter' && type === 'FRONT'));
      assert.equal(!issue(p, v), ok, id + type);
      if (type) {
        p.defense.arc = 360;
        assert.equal(!shieldReason(p, id), ok);
      }
      p.hull.shieldRadius = 0;
      assert(issue(p, v));
      delete p.defense;
      p.specialDefense = { id: 'phasecloak', cost: 0.1, upkeep: 0.1 };
      assert(issue(p, v));
      assert.throws(() => variantPlan(p));
    }
  }
});
test('433 draft remains recoverable when an inactive variant loses its shield. Export refuses stale assignments', async () => {
  const { p, v, d, a } = fixture('OMNI');
  v.entries.push({ ...a, name: 'Other', sMods: ['frontemitter'] });
  assert(!issue(p, v));
  setEmitter(p, 'FRONT');
  assert.match(issue(p, v)!, /Other/);
  assert(validate(p).warnings.some((x) => x.includes('Other')));
  await assert.rejects(compile(d), /Other/);
  setEmitter(p, 'OMNI');
  assert(!issue(p, v));
});
test('433 all five S-mod exports declare both flags without double billing', async () => {
  for (const id of shieldMods.keys()) {
    const { p, d, v, a } = fixture(id === 'frontemitter' ? 'OMNI' : 'FRONT');
    const base = reviewFits(p, a).op;
    a.hullMods = [id];
    assert(reviewFits(p, a).op > base);
    a.sMods = [id];
    assert(shape(v));
    a.hullMods = [];
    assert.equal(reviewFits(p, a).op, base);
    const { files, ns } = await compile(d),
      saved = JSON.parse(files.get('data/variants/' + ns + '_hull_Trial.variant'));
    assert.deepEqual(saved.sMods, [id]);
    assert.deepEqual(saved.permaMods, [id]);
    assert.deepEqual(saved.hullMods, []);
  }
});
test('433 incompatible roles, duplicate conversions and multiple S-mods', () => {
  const { p, v, a } = fixture('OMNI');
  a.hullMods = ['frontemitter', 'adaptiveshields'];
  assert.match(issue(p, v)!, /other shield/);
  a.hullMods = [];
  for (const ids of [['heavyarmor'], ['frontemitter', 'advancedshieldemitter'], null, {}]) {
    a.sMods = ids;
    assert(shape(v));
  }
  delete a.sMods;
  v.builtIns = ['frontemitter'];
  assert(shape(v));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initial, reviewFits, issue, shape, variantPlan } from '../src/loadouts.ts';
import { supportedMods } from '../src/hullmods.ts';
import { mkdtemp, mkdir, writeFile, unlink, rmdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url),
  { compile } = require('../assembly-export.cjs');
function fixture() {
  const d = structuredClone(require('../assembly-example.json')),
    p = d.base;
  p.variants = initial(p);
  return { p, d, v: p.variants };
}
test('432 role matrix, no OP charged twice, no implicit change of source hull', async () => {
  for (const m of supportedMods.filter((x) =>
    ['auxiliarythrusters', 'reinforcedhull', 'heavyarmor'].includes(x.id),
  )) {
    const { p, v, d } = fixture(),
      a = v.entries[0],
      before = structuredClone(p.hull);
    const base = reviewFits(p, a).op;
    a.hullMods = [m.id];
    assert.equal(reviewFits(p, a).op, base + m.op!);
    v.budget = base;
    assert.match(issue(p, v)!, /exceeds/);
    a.hullMods = [];
    a.permaMods = [m.id];
    assert.equal(reviewFits(p, a).op, base);
    assert.deepEqual(variantPlan(p)!.variants[0].permaMods, [m.id]);
    v.builtIns = [m.id];
    assert.match(shape(v)!, /already assigned/);
    await assert.rejects(compile(d));
    a.permaMods = [];
    const { ns, files } = await compile(d);
    assert(JSON.parse(files.get('data/hulls/' + ns + '_hull.ship')).builtInMods.includes(m.id));
    assert.deepEqual(p.hull, before);
  }
});
test('432 invalid, unknown, duplicate and inactive assignments block export', () => {
  for (const bad of [
    null,
    1,
    {},
    ['__proto__'],
    ['hardenedshieldemitter'],
    ['heavyarmor', 'heavyarmor'],
  ]) {
    const { p, v } = fixture();
    v.entries.push({ ...v.entries[0], name: 'Reserve', permaMods: bad });
    assert(shape(v));
    assert.throws(() => variantPlan(p));
  }
});
test('432 installation drift blocks export even with no fittings', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'sw432-')),
    dir = path.join(root, 'starsector-core', 'data', 'hullmods'),
    file = path.join(dir, 'hull_mods.csv');
  await mkdir(dir, { recursive: true });
  const { p, v } = fixture();
  v.entries[0].fits = [];
  v.builtIns = ['heavyarmor'];
  const check = () => require('../native/fitting-check.cjs').checkFittings(root, p);
  try {
    for (const [id, op, script] of [
      ['heavyarmor', '20', 'data.hullmods.HeavyArmor'],
      ['other', '20', 'data.hullmods.HeavyArmor'],
      ['heavyarmor', '21', 'data.hullmods.HeavyArmor'],
      ['heavyarmor', '20', 'bad'],
    ]) {
      const row = Array(16).fill('');
      row[1] = id;
      row[13] = op;
      row[15] = script;
      await writeFile(file, row.join(','));
      if (id === 'heavyarmor' && op === '20' && script !== 'bad') {
        await check();
      } else {
        await assert.rejects(check(), /changed hull/);
      }
    }
  } finally {
    await unlink(file);
    await rmdir(dir);
    await rmdir(path.dirname(dir));
    await rmdir(path.dirname(path.dirname(dir)));
    await rmdir(root);
  }
});

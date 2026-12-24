import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { initial, reviewFits, issue, shape, rebind, variantPlan, editable } from '../src/loadouts.ts';
import { differences } from '../src/assembly-sync.ts';
const require = createRequire(import.meta.url),
  { compile } = require('../assembly-export.cjs');
const sample = () => {
  const d = structuredClone(require('../assembly-example.json')),
    p = d.base;
  p.hull.weaponSlots = [
    {
      id: 'P',
      locations: [0, 0],
      size: 'SMALL',
      type: 'BALLISTIC',
      mount: 'HARDPOINT',
      angle: 0,
      arc: 10,
    },
  ];
  p.lidarTrialId = 'P';
  p.variants = initial(p);
  delete p.lidarTrialId;
  return d;
};
test('430 independent names, groups, active order and shared OP ceiling', async () => {
  const d = sample(),
    p = d.base,
    v = p.variants;
  const copy = structuredClone(v.entries[0]);
  v.entries.push(copy);
  assert.match(issue(p, v)!, /different name/);
  copy.name = 'Alternate';
  copy.vents = 12;
  copy.fits[0].item = 'railgun';
  v.active = 1;
  assert.equal(reviewFits(p, copy).op, 19);
  const original = JSON.stringify(d),
    { ns, files } = await compile(d);
  const variants = ['Trial', 'Loadout1'].map((id) =>
    JSON.parse(files.get('data/variants/' + ns + '_hull_' + id + '.variant')),
  );
  assert.deepEqual(
    variants.map((x) => x.displayName),
    ['Alternate', 'Standard'],
  );
  assert.deepEqual(
    variants.map((x) => x.weaponGroups[0].weapons.P),
    ['railgun', 'lightac'],
  );
  assert.deepEqual(variants[0].modules, variants[1].modules);
  assert.equal(JSON.stringify(d), original);
});
test('430 block stale, repeated, built-in, wrong size and wrong category slots', async () => {
  const d = sample(),
    p = d.base,
    a = p.variants.entries[0];
  for (const item of ['heavyac', 'pdlaser', 'unknown', '__proto__']) {
    a.fits[0].item = item;
    await assert.rejects(compile(d), /incompatible/);
  }
  a.fits[0].item = 'lightac';
  a.fits.push({ ...a.fits[0] });
  assert.throws(() => variantPlan(p));
  a.fits.pop();
  p.hull.builtInWeapons = { P: 'lightac' };
  assert.equal(editable(p).length, 0);
  assert.throws(() => variantPlan(p));
});
test('430 renaming and deletion follow references and notify assembly review', () => {
  const p = sample().base,
    before = structuredClone(p);
  rebind(p, 'P', 'A');
  assert.deepEqual(differences(before, p), ['loadouts']);
  assert.throws(() => variantPlan(p));
  p.hull.weaponSlots[0].id = 'A';
  assert.equal(variantPlan(p)!.slots.length, 1);
  rebind(p, 'A');
  assert.equal(variantPlan(p)!.slots.length, 0);
  for (const x of [-1, 31, 1.2, NaN]) {
    p.variants.entries[0].vents = x;
    assert(shape(p.variants));
  }
});
test('430 stock definition checks catch a missing or changed file in an isolated folder', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'ship430-')),
    dir = path.join(root, 'starsector-core/data/weapons');
  const check = () => require('../native/fitting-check.cjs').checkFittings(root, sample().base);
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, 'weapon_data.csv'),
      'name,id,a,b,c,d,e,f,g,h,i,OPs\nTest,lightac,,,,,,,,,,4\n',
    );
    await assert.rejects(check(), /Missing/);
    const file = path.join(dir, 'lightac.wpn');
    await writeFile(
      file,
      JSON.stringify({ id: 'lightac', type: 'ENERGY', size: 'SMALL', specClass: 'projectile' }, null, 2),
    );
    await assert.rejects(check(), /changed/);
    await writeFile(
      file,
      JSON.stringify(
        { id: 'lightac', type: 'BALLISTIC', size: 'SMALL', specClass: 'projectile' },
        null,
        2,
      ),
    );
    await check();
  } finally {
    await rm(root, { recursive: true });
  }
});

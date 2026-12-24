import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const { compile, publish } = require('../assembly-export.cjs');
const sample = () => structuredClone(require('../assembly-example.json'));
test('Independent assembly namespaces, stable slot mapping and game-only dependencies', async () => {
  const a = sample(),
    original = sample();
  const { files, ns } = await compile(a),
    b = await compile(a);
  assert.notEqual(ns, b.ns);
  assert.deepEqual(a, original);
  const meta = JSON.parse(files.get('mod_info.json'));
  assert.equal(meta.id, ns);
  assert.equal(meta.dependencies, undefined);
  assert.equal(meta.jars, undefined);
  assert.ok(files.has('data/missions/' + ns + '/MissionDefinition.java'));
  const root = JSON.parse(files.get('data/hulls/' + ns + '_hull.ship'));
  assert.deepEqual(
    root.weaponSlots.map((s) => s.locations),
    [
      [-6, 104],
      [-6, -104],
    ],
  );
  const variant = JSON.parse(files.get('data/variants/' + ns + '_hull_Trial.variant'));
  for (const [i, row] of variant.modules.entries()) {
    const id = row[root.weaponSlots[i].id];
    assert.equal(id, ns + '_p' + (i + 1) + '_Trial');
    assert.ok(files.has('data/variants/' + id + '.variant'));
  }
  for (const [file, text] of files) {
    if (typeof text === 'string') {
      assert.doesNotMatch(text, /kayn\.campaign|sw46_|\.jar|kayn_camp45/i, file);
    }
  }
});
test('Data-only export uses no scripts and accepts a single named section', async () => {
  const a = sample();
  a.effects = a.mission = false;
  a.parts.shift();
  const { files, ns } = await compile(a);
  assert.equal([...files.keys()].filter((k) => /java|jar|hullmods|missions/.test(k)).length, 0);
  assert.deepEqual(JSON.parse(files.get('data/variants/' + ns + '_hull_Trial.variant')).modules, [
    { VANE_2: ns + '_p2_Trial' },
  ]);
});
test('Bad inputs blocked before publication', async () => {
  for (const [mutate, error] of [
    [(x) => (x.parts = Array(257).fill(x.parts[0])), /Attach up to/],
    [(x) => (x.parts = null), /Attach up to/],
    [(x) => (x.parts[0].key = 2), /unique attachment/],
    [(x) => (x.name = '../old'), /letters/],
    [(x) => (x.parts[0].x = 104), /share a position/],
    [(x) => (x.parts[0].x = Infinity), /finite positions/],
    [(x) => (x.base.image = 'data:image/png;base64,QQ=='), /Invalid PNG/],
  ]) {
    const a = sample();
    mutate(a);
    await assert.rejects(compile(a), error);
  }
});
test('same name and destination create new siblings without overwriting', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'assembly47-'));
  try {
    const keep = path.join(root, 'mod_info.json');
    await fs.writeFile(keep, 'sentinel');
    const a = await publish(root, sample()),
      saved = await fs.readFile(path.join(a, 'mod_info.json'));
    const b = await publish(root, sample());
    assert.notEqual(a, b);
    assert.equal(await fs.readFile(keep, 'utf8'), 'sentinel');
    assert.deepEqual(await fs.readFile(path.join(a, 'mod_info.json')), saved);
  } finally {
    await fs.rm(root, { recursive: true });
  }
});

test('solo ship keeps defense, view offset and stock engines without section scripts', async () => {
  const a = sample();
  a.parts = [];
  a.effects = true;
  a.base.defense = { type: 'FRONT', arc: 150, upkeep: 0.4, efficiency: 0.7 };
  a.base.hull.viewOffset = 100;
  a.base.hull.engineSlots[0].style = 'MIDLINE';
  const { ns, files } = await compile(a);
  const h = JSON.parse(files.get('data/hulls/' + ns + '_hull.ship'));
  assert.equal(h.engineSlots[0].style, 'MIDLINE');
  assert.equal(h.viewOffset, 100);
  assert.equal(h.defense, undefined);
  assert.equal(JSON.parse(files.get('data/variants/' + ns + '_hull_Trial.variant')).modules, undefined);
  assert.ok(!files.has('data/hullmods/hull_mods.csv'));
  assert.match(files.get('data/hulls/ship_data.csv'), /FRONT,,150,0.4,0.7/);
  a.base.hull.engineSlots[0].style = 'ONLY_FROM_MOD';
  await assert.rejects(compile(a), /stock engine style/);
});

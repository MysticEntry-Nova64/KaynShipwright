import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { differences, review, refreshed } from '../src/assembly-sync.ts';
import { systemFields } from '../src/systems.ts';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const sample = () => structuredClone(require('../assembly-example.json'));
const { readSystems, preflight } = require('../native/system-index.cjs');
const { compile } = require('../assembly-export.cjs');
test('sync changes one copy without moving sections or editing source', () => {
  const d = sample(),
    p = structuredClone(d.base);
  p.systemId = 'displacer';
  assert.deepEqual(differences(d.base, p), ['ship system']);
  assert.equal(review(d, p, [p]).length, 1);
  const next = refreshed(d, 0, p);
  assert.deepEqual(next.parts, d.parts);
  assert.notEqual(next.base, p);
  assert.equal(review(next, p, [p]).length, 0);
  assert.equal(review(d, p, [p, d.base])[0].ambiguous, true);
  assert.equal(d.base.systemId, undefined);
  const section = structuredClone(d.parts[0].project);
  section.hull.hullName = 'Changed';
  assert(review(d, d.base, [d.base, section]).some((r) => r.index === 1));
  assert.deepEqual(refreshed(d, 1, section).base, d.base);
});
test('sprite, cloak costs and wing changes cannot slip past comparison', () => {
  const p = sample().base;
  assert.deepEqual(
    differences(p, {
      ...p,
      image: 'new',
      flightDeck: { capacity: 2 },
      specialDefense: { id: 'phasecloak', cost: 0.2 },
    }),
    ['defense', 'wings', 'sprite'],
  );
});
test('unmapped IDs and child systems block standalone export', async () => {
  const d = sample();
  d.base.unmappedSystems = ['canister_flak'];
  await assert.rejects(compile(d), /imported systems/);
  delete d.base.unmappedSystems;
  d.parts[0].project.systemId = 'displacer';
  await assert.rejects(compile(d), /base hull/);
  assert.throws(() => systemFields({ systemId: 'mine_strike' } as any));
});
test('missing files, duplicate rows and incompatible types fail preflight', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'shipwright427-'));
  const dir = path.join(root, 'starsector-core', 'data', 'shipsystems');
  await mkdir(dir, { recursive: true });
  const csv = path.join(dir, 'ship_systems.csv'),
    definition = path.join(dir, 'displacer.system');
  const row = 'name,id\nPhase Skimmer,displacer\n';
  await writeFile(csv, row);
  const check = () => preflight(root, { systemId: 'displacer' });
  await assert.rejects(check(), /Missing/);
  await writeFile(definition, '{\n"id":"displacer",\n"type":"OTHER",\n"range":300\n}');
  await assert.rejects(check(), /differs/);
  await writeFile(definition, '{\n"id":"displacer",\n"type":"DISPLACER",\n"range":300\n}');
  await check();
  await writeFile(csv, row + 'Other,displacer\n');
  await assert.rejects(check(), /Duplicate/);
  assert.equal(await readSystems(null), null);
});
test('assembly and editor separate through repeated updates', () => {
  let d = sample();
  const attachments = structuredClone(d.parts);
  for (let i = 0; i < 200; i++) {
    const p = { ...d.base, systemId: i % 2 ? 'plasmajets' : 'displacer' };
    d = refreshed(d, 0, p);
    assert.equal(review(d, p, [p]).length, 0);
  }
  assert.deepEqual(d.parts, attachments);
});

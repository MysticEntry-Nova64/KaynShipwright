import { durability, sectionFlux } from '../src/durability.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
test('legacy defaults and invalid values', () => {
  assert.deepEqual(durability({}), { hitpoints: 6000, 'armor rating': 400 });
  for (const integrity of [0, 1.5, NaN, Infinity, -20, 100001]) {
    assert.throws(() => durability({ integrity }));
  }
  assert.throws(() => durability({ plating: -1 }));
  assert.equal(durability({ plating: 0 })['armor rating'], 0);
});

import { appendSections } from '../src/components.ts';
test('template groups retain local spacing and isolate identity, budget and names', () => {
  const a: any = {
    key: 1,
    x: 0,
    y: 0,
    group: 'Port',
    cargo: 90,
    integrity: 1000,
    project: { name: 'example' },
  };
  const [base, b, c] = appendSections([a], [a, { ...a, key: 2, y: 7 }]);
  assert.equal(b.key, 2);
  assert.equal(c.key, 3);
  assert.equal(b.x, 10);
  assert.equal(c.y - b.y, 7);
  assert.equal(b.group, c.group);
  assert.notEqual(b.group, a.group);
  assert.equal(b.cargo, undefined);
  assert.equal(base.cargo, 90);
  assert.equal(b.integrity, 1000);
  assert.notEqual(b.project, a.project);
  assert.throws(() => appendSections([a], []));
});

import { occupancy } from '../src/operational.ts';
test('repair cannot cure a pre-existing overload', () => {
  assert.deepEqual(occupancy(973, 302, 973, 250), { cargo: 0, people: 52 });
  assert.deepEqual(occupancy(973, 302, 1030, 280), { cargo: 0, people: 22 });
});

test('independent section flux and dissipation', () => {
  assert.deepEqual(sectionFlux({}), { 'max flux': 2000, 'flux dissipation': 100 });
  assert.equal(sectionFlux({ cooling: 0 })['flux dissipation'], 0);
  assert.throws(() => sectionFlux({ fluxPool: 0 }));
});

import { createRequire } from 'node:module';
const req = createRequire(import.meta.url),
  { compile } = req('../assembly-export.cjs');
const armed = () => {
  const design = structuredClone(req('../assembly-example.json')),
    part = design.parts[0];
  part.project.hull.weaponSlots = [
    {
      id: 'POD_AC',
      mount: 'TURRET',
      size: 'SMALL',
      type: 'BALLISTIC',
      arc: 120,
      angle: 15,
      locations: [2, 4],
    },
  ];
  part.project.variants = {
    active: 0,
    entries: [
      {
        name: 'Gunner',
        vents: 0,
        capacitors: 0,
        groups: Array.from({ length: 3 }, () => ({ mode: 'LINKED', auto: true })),
        fits: [{ slot: 'POD_AC', item: 'lightac', group: 0 }],
      },
    ],
  };
  return design;
};
test('fitted turret keeps geometry and group in standalone child', async () => {
  const d = armed(),
    snapshot = structuredClone(d);
  const { files, ns } = await compile(d);
  const id = ns + '_p1';
  const h = JSON.parse(files.get('data/hulls/' + id + '.ship'));
  assert.deepEqual(h.weaponSlots, d.parts[0].project.hull.weaponSlots);
  const v = JSON.parse(files.get('data/variants/' + id + '_Trial.variant'));
  assert.deepEqual(v.weaponGroups, [{ weapons: { POD_AC: 'lightac' }, mode: 'LINKED', autofire: true }]);
  assert.equal(JSON.parse(files.get('mod_info.json')).dependencies, undefined);
  assert.deepEqual(d, snapshot);
});
test('export rejects incompatible equipment, duplicate IDs and invalid child stats', async () => {
  const wrong = armed();
  wrong.parts[0].project.hull.weaponSlots[0].type = 'ENERGY';
  await assert.rejects(compile(wrong));
  const duplicate = armed();
  duplicate.parts[0].project.hull.weaponSlots.push({
    ...duplicate.parts[0].project.hull.weaponSlots[0],
  });
  await assert.rejects(compile(duplicate));
  const invalid = armed();
  invalid.parts[0].plating = 0.25;
  await assert.rejects(compile(invalid), /plating/);
});

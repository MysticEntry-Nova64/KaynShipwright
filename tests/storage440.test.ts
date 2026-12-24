import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { storagePlan } from '../src/section-cargo.ts';
const req = createRequire(import.meta.url);
const { compile } = req('../assembly-export.cjs');
const fixture = req('../assembly-example.json');
test('storage losses follow slots across reorder and repeated preview', () => {
  const parts = [
    { key: 7, fuel: 40, cargo: 100 },
    { key: 3, fuel: 30, cargo: 150 },
  ];
  for (let i = 0; i < 100; i++) {
    const { fuel, cargo } = storagePlan(fixture.base, parts.reverse(), new Set(i % 2 ? [7] : [3, 7]));
    assert.equal(fuel.fixed, 60);
    assert.equal(fuel.available, i % 2 ? 90 : 60);
    assert.equal(cargo.available, i % 2 ? 750 : 600);
  }
});
test('invalid fuel never reaches generated code', async () => {
  for (const amount of [131, -1, 1.5, '100', null, Infinity, NaN]) {
    const d = structuredClone(fixture);
    d.parts[0].fuel = amount;
    await assert.rejects(compile(d), /fuel/i);
  }
});
test('separate and combined allocations work independently of visuals', async () => {
  for (const effects of [true, false]) {
    for (const cargo of [0, 850]) {
      const d = structuredClone(fixture);
      d.effects = effects;
      Object.assign(d.parts[0], { fuel: 130, cargo });
      const { files, ns } = await compile(d);
      const text = files.get('data/hullmods/Hold_' + ns + '.java');
      assert.match(text, /VANE_1.*return 130;/);
      assert.equal(text.includes('return 850;'), !!cargo);
      assert.doesNotMatch(text, /FUEL_MAP|SLOT_MAP|addFuel|removeFuel/);
    }
  }
});

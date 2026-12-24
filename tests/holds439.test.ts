import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const { compile } = req('../assembly-export.cjs');
const fixture = req('../assembly-example.json');
test('legacy assembly remains free of cargo code, effects and cargo export independently', async () => {
  for (const effects of [false, true]) {
    for (const amount of [0, 77]) {
      const d = structuredClone(fixture);
      d.effects = effects;
      if (amount) {
        d.parts[1].cargo = amount;
      }
      const { ns, files } = await compile(d);
      const mods = JSON.parse(files.get('data/hulls/' + ns + '_hull.ship')).builtInMods;
      assert.equal(mods.includes('Hold_' + ns), !!amount);
      assert.equal(mods.includes('FX_' + ns), effects);
      const hold = files.get('data/hullmods/Hold_' + ns + '.java');
      assert.equal(!!hold, !!amount);
      if (hold) {
        assert.match(hold, /VANE_2.*return 77;/);
      }
    }
  }
});
test('overallocated or malformed assemblies cannot compile', async () => {
  for (const amount of [851, -1, 1.5, '100', null]) {
    const d = structuredClone(fixture);
    d.parts[0].cargo = amount;
    await assert.rejects(compile(d), /cargo/i);
  }
});

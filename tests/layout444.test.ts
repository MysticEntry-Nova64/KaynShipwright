import test from 'node:test';
import assert from 'node:assert/strict';
import { fitScale, scales, densities } from '../src/interface-layout.ts';
import { save, load, defaults } from '../src/preferences.ts';
import { matches } from '../src/action-map.ts';
test('scale and density survive independently, bad fields recover', () => {
  let raw = '{"version":1,"scale":999,"density":"tiny","theme":"folio"}';
  const store = {
    getItem: () => raw,
    setItem: (_: string, s: string) => {
      raw = s;
    },
  };
  assert.deepEqual(load(store), { ...defaults, theme: 'folio' });
  for (const scale of scales) {
    for (const density of densities) {
      const p = { ...defaults, scale, density };
      save(store, p);
      assert.deepEqual(load(store), p);
    }
  }
});
test('constrained layout retains requested scale on return', () => {
  for (const scale of scales) {
    assert.equal(fitScale(scale, 1900, 1000), scale);
    assert.equal(fitScale(scale, 1064, 681), Math.min(100, scale));
    assert.equal(fitScale(scale, 820, 510), 80);
  }
  for (const v of [0, NaN, Infinity, -20, 130]) {
    assert.equal(fitScale(v, 1900, 1000), 100);
  }
});
test('scaling the interface remains distinct from scaling the ship', () => {
  for (const t of ['workspace density', 'interface scale', 'text size']) {
    assert.equal(matches(t)[0].id, 'settings');
  }
  assert.equal(matches('make ship bigger')[0].id, 'scale');
});
test('movement has one home and old queries still work', () => {
  assert.equal(matches('Editor controls')[0].id, 'settings');
  assert.equal(matches('Keyboard movement')[0].id, 'nudgeStep');
  assert.equal(matches('Return to canvas')[0].id, 'focusCanvas');
});

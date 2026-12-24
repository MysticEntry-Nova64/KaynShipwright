import test from 'node:test';
import assert from 'node:assert/strict';
import { key, load, save, defaults, themes } from '../src/preferences.ts';
import { matches } from '../src/action-map.ts';
function store(raw: string | null = null) {
  const map = new Map([
    [key, raw],
    ['shipwright.nudge.1', '2'],
  ]);
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}
test('legacy movement survives missing, corrupt and unsupported settings', () => {
  for (const bad of [null, '{', 'null', '[1]', '{"version":9}']) {
    assert.deepEqual(load(store(bad)), { ...defaults, step: 2 });
  }
  assert.deepEqual(
    load({
      getItem() {
        throw Error();
      },
      setItem() {},
    }),
    defaults,
  );
});
test('invalid fields fall back independently', () => {
  const s = store(
    JSON.stringify({
      version: 1,
      theme: 'missing',
      motion: 'reduce',
      grid: 'soft',
      step: -5,
      tips: 'no',
    }),
  );
  assert.deepEqual(load(s), { ...defaults, step: 2, motion: 'reduce', grid: 'soft' });
});
test('round trip all themes and preserve newer settings', () => {
  for (const item of themes) {
    const s = store();
    const p = { ...defaults, theme: item.id };
    save(s, p);
    assert.deepEqual(load(s), p);
  }
  const s = store('{"version":2}');
  assert.throws(() => save(s, defaults));
  assert.equal(s.getItem(key), '{"version":2}');
});
test('Find routes preferences, colors and exact action consistently', () => {
  for (const q of ['settings', 'theme', 'graphite', 'preferences']) {
    assert.equal(matches(q)[0].id, 'settings');
  }
});

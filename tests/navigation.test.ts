import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matches, lookup, tools } from '../src/action-map.ts';
import { anchoredBox } from '../src/inspector.ts';
import { validate } from '../src/core.ts';
import fs from 'node:fs';
test('Shared routes rank identifiers and use only current objects', () => {
  const ids = ['ME012', 'ME01', 'ME02'];
  assert.equal(matches('me01', ids)[0].objectId, 'ME01');
  assert.equal(matches('me01', []).length, 0);
  assert.equal(
    matches('', ids).some((a) => a.objectId),
    false,
  );
  assert.equal(matches('hull id')[0].id, 'hullId');
  for (const [id, title] of tools) {
    assert.equal(lookup(id).name, title);
  }
});
test('Locators preserve the core validation contract, including unmapped issues', () => {
  const hull = JSON.parse(fs.readFileSync(new URL('../assets/verdant.ship', import.meta.url), 'utf8'));
  hull.hullId = 'bad id';
  hull.spriteName = '../bad.png';
  const p = { version: 1, image: '', hull };
  const seen: unknown[] = [];
  const withTargets = validate(p, (...a) => seen.push(a));
  assert.deepEqual(withTargets, validate(p));
  assert.deepEqual(seen.slice(0, 2), [
    ['error', 1, { field: 'hullId' }],
    ['error', 2, { field: 'spritePath' }],
  ]);
});
test('Left and right edges independently preserve the drawing origin', () => {
  for (const left of [0, 222]) {
    for (const right of [0, 274]) {
      for (const w of [360, 960]) {
        const box = anchoredBox(1440, 820, w, 430, right, left);
        const scale = Math.min(1440 / box.w, 820 / box.h);
        assert.ok(Math.abs(720 - box.shift * scale - (left + (1440 - left - right) / 2)) < 1e-8);
      }
    }
  }
});

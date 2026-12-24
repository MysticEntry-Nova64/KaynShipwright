import test from 'node:test';
import assert from 'node:assert/strict';
import { tripError } from '../src/campaign.ts';
import { place, Occupancy } from '../src/label-layout.ts';
import { matches, lookup } from '../src/action-map.ts';
test('Missing trip inputs fail before arithmetic, optional crew can be absent', () => {
  const valid = { days: 0, distance: 0, deployments: 0, cargo: 0 };
  assert.equal(tripError(valid), undefined);
  for (const field of Object.keys(valid)) {
    const partial = { ...valid };
    Reflect.deleteProperty(partial, field);
    assert.match(tripError(partial) ?? '', new RegExp(field));
  }
});
test('Label slots reject an empty budget and ignore stale fractional hints', () => {
  const candidate = (prior: number, limit: number) =>
    place({ x: 45, y: 45, r: 4 }, 16, 10, { x: 0, y: 0, w: 100, h: 100 }, new Occupancy(), prior, limit);
  assert.throws(() => candidate(-1, 0), RangeError);
  assert.deepEqual(candidate(0.5, 8), candidate(-1, 8));
  assert.equal(candidate(3, 8).slot, 3);
});
test('Find keeps exact labels first and rejects unknown actions', () => {
  assert.equal(matches('shield radius')[0].name.toLowerCase(), 'shield radius');
  assert.throws(() => lookup('unknown-test-472'), /Unknown action/);
});

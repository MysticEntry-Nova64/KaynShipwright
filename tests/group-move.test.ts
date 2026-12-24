import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fromShip } from '../src/core.ts';
import { edit } from '../src/geometry.ts';
import { combine, translateGroup } from '../src/group-move.ts';
const fixture = () =>
  fromShip(
    JSON.parse(fs.readFileSync(new URL('../assets/verdant.ship', import.meta.url), 'utf8')),
    'data:image/png;base64,AA==',
  );
test('Box selection deduplicates linked markers, toggles and excludes radius handles', () => {
  const a = { kind: 'mount', id: 'A' } as const;
  assert.deepEqual(combine([], [a, a, { kind: 'radius' }]), [a]);
  assert.deepEqual(combine([a], [a, a], true), []);
});
test('Moving linked slots translates all anchors exactly once', () => {
  const p = fixture(),
    [s, t] = p.hull.weaponSlots;
  s.locations = [2, 4, 8, 7];
  t.locations = [0, 1];
  const a = { kind: 'mount', id: s.id } as const;
  translateGroup(p, [a, a, { kind: 'mount', id: t.id }], [0.25, -2]);
  assert.deepEqual(s.locations, [2.25, 2, 8.25, 5]);
  assert.deepEqual(t.locations, [0.25, -1]);
});
test('Invalid geometry or stale targets leave source unchanged', () => {
  const p = fixture();
  p.hull.bounds = [0, 0, 10, 0, 10, 10, 0, 10];
  const before = structuredClone(p);
  const picks = [
    { kind: 'vertex', index: 0 },
    { kind: 'vertex', index: 1 },
  ] as const;
  assert.throws(() => edit(p, (q) => translateGroup(q, [...picks], [0, 10])));
  assert.throws(() =>
    edit(p, (q) =>
      translateGroup(
        q,
        [
          { kind: 'engine', index: 0 },
          { kind: 'engine', index: 9999 },
        ],
        [0, 1],
      ),
    ),
  );
  assert.deepEqual(p, before);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fromShip, toScreen, toShip } from '../src/core.ts';
import { relocate } from '../src/origin.ts';
test('center preserves sprite geometry and custom data', () => {
  const p = fromShip(
    JSON.parse(readFileSync('assets/verdant.ship', 'utf8')),
    'data:image/png;base64,abc',
  );
  const h = p.hull;
  h.custom = { note: 'retained' };
  h.weaponSlots[0].locations.push(3, 6);
  const points = (a: typeof h) =>
    [
      a.bounds,
      a.shieldCenter,
      ...a.engineSlots.map((e) => e.location),
      ...a.weaponSlots.map((s) => s.locations),
    ].flatMap((ns) => {
      const out = [];
      for (let i = 0; i < ns.length; i += 2) {
        out.push(...toScreen({ ...p, hull: a }, [ns[i], ns[i + 1]]));
      }
      return out;
    });
  const before = points(h);
  const next = relocate(p, [122, 187]);
  const after = points(next);
  assert.ok(after.every((n, i) => Math.abs(n - before[i]) < 1e-8));
  assert.deepEqual(next.custom, h.custom);
  assert.deepEqual(toShip({ ...p, hull: next }).center, [122, 187]);
  assert.deepEqual(relocate(p, [122, 187], false).bounds, h.bounds);
  assert.throws(() => relocate(p, [NaN, 0]));
  assert.deepEqual(points(h), before);
});

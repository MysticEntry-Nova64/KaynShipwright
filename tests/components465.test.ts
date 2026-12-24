import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { assign, organize, sectionLimit } from '../src/components.ts';
import { scanFor, fitScan } from '../src/scan-radius.ts';
import { storagePlan } from '../src/section-cargo.ts';
const require = createRequire(import.meta.url);
const sample = () => structuredClone(require('../assembly-example.json'));
test('offset shield is a conservative envelope and inactive special defense ignores it', () => {
  const p = sample().base;
  Object.assign(p.hull, {
    shieldCenter: [0, 200],
    shieldRadius: 1024,
    collisionRadius: 195,
    bounds: [],
  });
  p.defense = { type: 'FRONT', arc: 120, efficiency: 1, upkeep: 0 };
  assert.equal(scanFor(p)?.recommendation, 1224);
  assert.match(scanFor(p)!.warning, /before registering/);
  assert.ok(fitScan(p));
  assert.equal(scanFor(p)?.warning, '');
  delete p.defense;
  p.specialDefense = { id: 'damper' };
  p.hull.collisionRadius = 195;
  assert.equal(fitScan(p), false);
});
test('templates partition existing capacity and copies do not repeat contributions', () => {
  const { parts, base } = sample();
  for (const kind of ['fuel', 'cargo', 'berths', 'thrust'] as const) {
    const q = assign(base, parts, parts[0], kind);
    q.group = 'Left';
    const all = organize([q, parts[1]], q, 'copy');
    const x = storagePlan(base, all, new Set([q.key]))[kind];
    assert.equal(x.lost, q[kind]);
    assert.equal(x.allocated, q[kind]);
    assert.equal(x.available + x.lost, x.intact);
  }
});
test('group rotation uses anchor, export keeps direct attachments, invalid move is atomic', async () => {
  const d = sample();
  for (const p of d.parts) {
    p.group = 'Arm';
  }
  const a = d.parts[0],
    b = d.parts[1],
    original = JSON.stringify(d);
  assert.throws(() => organize(d.parts, a, 'move', 10001, 0));
  const parts = organize(d.parts, a, 'rotate');
  assert.equal(JSON.stringify(d), original);
  assert.equal(parts[1].y, a.y - (b.x - a.x));
  const { files, ns } = await require('../assembly-export.cjs').compile({ ...d, parts });
  const slots = JSON.parse(files.get('data/hulls/' + ns + '_hull.ship')).weaponSlots;
  assert.equal(slots.length, 2);
  assert.equal(slots[1].angle, 270);
  assert.deepEqual(slots[1].locations, [parts[1].y, -parts[1].x]);
  assert.equal(sectionLimit, 256);
});

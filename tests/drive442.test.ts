import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { drivePreview } from '../src/propulsion.ts';
import { storagePlan } from '../src/section-cargo.ts';
const req = createRequire(import.meta.url);
const d = req('../assembly-example.json');
test('thrust is optional and partitioned by key', () => {
  const p = [
    { key: 7, thrust: 35 },
    { key: 2, thrust: 65 },
  ];
  assert.equal(storagePlan(d.base, d.parts).thrust.available, 100);
  for (let i = 0; i < 100; i++) {
    assert.equal(storagePlan(d.base, p.reverse(), new Set([7])).thrust.available, 65);
    assert.equal(storagePlan(d.base, p, new Set([2, 7])).thrust.available, 0);
  }
  for (const v of [-1, 0.5, NaN, Infinity, 36]) {
    assert.throws(() => storagePlan(d.base, [p[1], { key: 5, thrust: v }]));
  }
});
test('unboosted drive preview and emergency floor', () => {
  const b = { 'max speed': 60, acceleration: 30, 'max burn': 8 };
  assert.deepEqual(drivePreview(b, 75), { 'max speed': 45, acceleration: 22.5, 'max burn': 6 });
  assert.deepEqual(drivePreview(b, 0), { 'max speed': 12, acceleration: 6, 'max burn': 2 });
  assert.deepEqual(drivePreview(b, 100), b);
});
test('drive only standalone and bad export', async () => {
  const x = structuredClone(d);
  x.parts[0].thrust = 35;
  const { compile } = req('../assembly-export.cjs');
  const { files, ns } = await compile(x);
  assert.match(String(files.get('data/hullmods/Hold_' + ns + '.java')), /return 35;/);
  x.parts[0].thrust = 101;
  await assert.rejects(compile(x), /thrust/);
});

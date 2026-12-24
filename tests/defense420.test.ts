import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { arcPath, defenseError, setEmitter } from '../src/defense.ts';
import type { Project } from '../src/core.ts';
const { parseDefense } = createRequire(import.meta.url)('../native/defense.cjs');
test('optional defense and correct angular range', () => {
  const p = { hull: { shieldRadius: 0, width: 40, height: 60 } } as Project;
  assert.equal(defenseError(undefined, 0), undefined);
  setEmitter(p, 'FRONT');
  assert.equal(p.hull.shieldRadius, 30);
  for (const arc of [-1, 0, 1.5, 361, NaN]) {
    assert.ok(defenseError({ ...p.defense!, arc }, 30));
  }
  for (const arc of [1, 90, 120, 180, 270, 360]) {
    assert.equal(defenseError({ ...p.defense!, arc }, 30), undefined);
  }
  assert.ok(defenseError(p.defense, 0));
  setEmitter(p, '');
  assert.equal(p.defense, undefined);
});
test('svg arcs have a full circle case and correct large-arc flag', () => {
  assert.equal(arcPath([0, 0], 100, 360, 0).split(' A ').length, 3);
  assert.match(arcPath([0, 0], 40, 270, 0), / A 40 40 0 1 1 /);
  assert.match(arcPath([0, 0], 40, 90, 0), / A 40 40 0 0 1 /);
});
test('optional table accepts quoted fields but never guesses conflicting or unsupported data', () => {
  const h = 'id,name,shield type,shield arc,shield efficiency,shield upkeep\r\n';
  const a = 'x,"text, ""quoted""",FRONT,150,0.7,0.4\r\n';
  assert.deepEqual(parseDefense(h + a, 'x'), { type: 'FRONT', arc: 150, efficiency: 0.7, upkeep: 0.4 });
  for (const s of [a + a, a.replace('FRONT', 'PHASE'), a.replace('150', ''), a.replace('150', 'bad')]) {
    assert.equal(parseDefense(h + s, 'x'), undefined);
  }
});

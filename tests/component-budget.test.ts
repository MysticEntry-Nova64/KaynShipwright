import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { componentBudget, nextContributor, scaleAdvice } from '../src/component-budget.ts';
const src = createRequire(import.meta.url)('../assembly-example.json');
test('empty, inactive and tied outlines use stable keys without mutation', () => {
  assert.equal(nextContributor([], 5), undefined);
  assert.deepEqual(componentBudget([]).outlines, []);
  const parts = Array.from({ length: 256 }, (_, i) => ({ ...src.parts[0], key: i + 2 }));
  const b = componentBudget(parts);
  assert.equal(b.outlines.length, 256);
  assert.equal(nextContributor(b.outlines, 257), 2);
  assert.equal(nextContributor(b.outlines, 99), 100);
  assert.deepEqual(b.systems, []);
});
test('active loadout changes independently of mounts and shields', () => {
  const parts = structuredClone(src.parts);
  parts[0].project.variants = { active: 0, entries: [{ fits: [] }, { fits: Array(24).fill({}) }] };
  parts[1].project.defense = { arc: 120 };
  assert.deepEqual(componentBudget(parts).systems, [parts[1].key]);
  parts[0].project.variants.active = 1;
  const original = structuredClone(parts);
  const b = componentBudget(parts);
  assert.match(b.lines[0], /sections 1 .*Fitted weapons 24 .*Shields 1/);
  assert.deepEqual(
    b.systems,
    parts.map((p: any) => p.key),
  );
  assert.deepEqual(original, parts);
});
test('no hardware limit inferred from sparse samples', () => {
  assert.equal(scaleAdvice(64), '');
  assert.equal(scaleAdvice(127), '');
  for (const n of [128, 144, 159]) {
    assert.match(scaleAdvice(n), /smoothness/);
  }
  for (const n of [160, 200, 256]) {
    assert.match(scaleAdvice(n), /one RC10 test/);
  }
});

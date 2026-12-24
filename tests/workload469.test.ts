import { test } from 'node:test';
import assert from 'node:assert/strict';
import { componentBudget, nextContributor } from '../src/component-budget.ts';
test('support navigation uses active shares and excludes ordinary structure', () => {
  const part = (key: number, extras = {}) =>
    ({ key, project: { hull: { bounds: [] } }, ...extras }) as any;
  const b = componentBudget([
    part(1, { capacityShare: 20, backupKey: 3 }),
    part(2, { gunShare: 5 }),
    part(3),
  ]);
  assert.deepEqual(b.support, [1, 2]);
  assert.equal(nextContributor(b.support, 2), 1);
  assert.deepEqual(b.systems, []);
  assert.match(b.lines.join(' '), /Support sections 2 .*Backup links 1/);
});

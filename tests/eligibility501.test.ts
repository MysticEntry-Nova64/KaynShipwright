import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eligibility, type RecordInfo } from '../src/eligibility.ts';
test('Discovery is not authorization to fit equipment', () => {
  const row: RecordInfo = {
    kind: 'weapon',
    id: 'heavyneedler',
    source: '',
    restricted: false,
    duplicate: false,
    name: 'Needler',
    range: 700,
  };
  const present = new Set([row.id]);
  assert.equal(eligibility(row, present), 'Catalog match');
  for (const patch of [
    { id: 'unknown' },
    { duplicate: true },
    { source: 'addon' },
    { restricted: true },
    { id: 'constructor' },
  ]) {
    assert.notEqual(eligibility({ ...row, ...patch }, present), 'Catalog match');
  }
  assert.equal(eligibility(row, new Set()), 'Inspect only');
});

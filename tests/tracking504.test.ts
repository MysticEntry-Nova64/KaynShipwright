import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tracking, separation } from '../src/tracking.ts';
const start = { forward: 100, port: 0 };
test('Both crossing directions, wrap, static and full-circle control', () => {
  assert.equal(separation(179, -179), -2);
  for (const port of [-100, 100]) {
    assert.match(tracking(start, { forward: 0, port }, 0, 90, 20, 10), /1.00 s · May leave/);
  }
  assert.doesNotMatch(tracking(start, start, 0, 90, 0, 10), /leaves/);
  assert.doesNotMatch(tracking(start, { forward: 0, port: 100 }, 0, 360, 0, 10), /leaves/);
  assert.match(tracking(start, start, 0, 10, 11, 10), /exceeds arc by 6.0/);
});

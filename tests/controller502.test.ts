import test from 'node:test';
import assert from 'node:assert/strict';
import { controllerGuide } from '../src/fire-control.ts';
test('empty group takes precedence over controller advice', () => {
  assert.match(controllerGuide(undefined, 0), /No fitted/);
});
test('group setting is distinct from live acquisition', () => {
  assert.match(controllerGuide({ auto: true, mode: 'LINKED' }, 2), /acquired/);
  assert.match(controllerGuide({ auto: false, mode: 'ALTERNATING' }, 2), /manually.*separate/);
  assert.doesNotMatch(controllerGuide({ auto: true, mode: 'ALTERNATING' }, 1), /separate/);
});

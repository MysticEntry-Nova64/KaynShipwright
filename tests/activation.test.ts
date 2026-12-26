import test from 'node:test';
import assert from 'node:assert/strict';
import { conditions, activationAdvice } from '../src/activation.ts';
test('combat observations remain optional and retain geometry warnings', () => {
  assert.equal(activationAdvice('unknown', true), '');
  assert.equal(activationAdvice('', false), '');
  for (const [key, , help] of conditions) {
    assert.equal(activationAdvice(key, true), help);
    assert.match(activationAdvice(key, false), /^Check range/);
  }
  assert.equal(new Set(conditions.map(([key]) => key)).size, conditions.length);
});

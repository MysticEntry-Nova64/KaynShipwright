import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intercept, leadFor } from '../src/lead.ts';
test('Lead distinguishes receding, closing, crossing and unknown shots', () => {
  const offset = { forward: 560, port: 0 };
  assert.equal(intercept(offset, offset, 560), null);
  assert.equal(intercept(offset, { forward: -560, port: 0 }, 560), 0.5);
  assert.equal(intercept(offset, { forward: -1120, port: 0 }, 560), 1 / 3);
  assert.equal(intercept(offset, { forward: 0, port: 1300 }, 1200), null);
  assert.match(
    leadFor('heavyneedler', offset, { forward: 0, port: -160 }, 550, 0, 10).text,
    /0.47 s · -7.7° · Outside arc · Beyond range/,
  );
  assert.match(leadFor('laser', offset, offset, 800, 0, 90).text, /unavailable/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { leadFor } from '../src/lead.ts';
test('turn estimate separates observed idle turret from hardpoint and unknown', () => {
  const aim = { forward: 500, port: 0 },
    idle = { forward: 0, port: 0 };
  const inspect = (mount: string, id = 'heavyneedler') =>
    leadFor(id, aim, idle, 700, 0, 10, mount).tracking;
  assert.match(inspect('TURRET') ?? '', /Turn 15.*[\s\S]*75°/);
  assert.match(inspect('HARDPOINT') ?? '', /Turn 3.75/);
  assert.doesNotMatch(inspect('HARDPOINT') ?? '', /75°.*idle/);
  assert.equal(inspect('TURRET', 'modgun'), undefined);
});

import { checkDesign } from '../src/navigation.ts';
import { fromShip } from '../src/core.ts';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
test('mixed review retains engine target and error severity', () => {
  const p = fromShip(
    JSON.parse(readFileSync('assets/verdant.ship', 'utf8')),
    'data:image/png;base64,abc',
  );
  p.hull.engineSlots[0].length = p.hull.engineSlots[0].width = 0;
  p.hull.hullId = 'invalid id';
  const a = checkDesign(p);
  assert.ok(a.errors.length);
  assert.equal(a.lines.find((l) => l.kind === 'warning')?.action?.engineIndex, 0);
});

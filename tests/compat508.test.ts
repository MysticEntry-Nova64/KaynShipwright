import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { fromShip, toShip, parseProject } from '../src/core.ts';
const { parseShip } = createRequire(import.meta.url)('../native/ship-format.cjs');
test('game comments end at CR, LF and CRLF while quoted mod data and nested fields survive editing', () => {
  const hull = JSON.parse(fs.readFileSync(new URL('../assets/verdant.ship', import.meta.url), 'utf8'));
  hull.otherMod = { label: '//#/* */ 水', nested: [false, null, { x: 4 }] };
  hull.weaponSlots[0].custom = { mode: 'alternate' };
  for (const newline of ['\r', '\n', '\r\n']) {
    const raw = '{# author' + newline + '// metadata' + newline + JSON.stringify(hull).slice(1);
    const project = fromShip(
      parseShip(raw),
      'data:image/png;base64,' +
        fs.readFileSync(new URL('../assets/verdant.png', import.meta.url), 'base64'),
    );
    const reopened = parseProject(JSON.stringify(project));
    assert.deepEqual(toShip(reopened), hull);
    reopened.hull.hullName = 'Revised';
    assert.deepEqual(toShip(reopened), { ...hull, hullName: 'Revised' });
  }
  assert.throws(() => parseShip('{"a":1,/*'));
});

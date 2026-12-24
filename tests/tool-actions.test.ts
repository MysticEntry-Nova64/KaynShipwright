import test from 'node:test';
import assert from 'node:assert/strict';
import { available, survivingSelection, toolRoutes } from '../src/tool-catalog.ts';
import { matches } from '../src/action-map.ts';
test('Each tool action and property is a unique exact Find destination', () => {
  assert.equal(new Set(toolRoutes.map((a) => a.id)).size, toolRoutes.length);
  for (const a of toolRoutes) {
    assert.equal(matches(a.name, [a.name + ' II'])[0]?.id, a.id, a.name);
  }
  assert.equal(matches('shield radius')[0]?.command, 'editRadius');
  assert.equal(matches('collision radius')[0]?.command, 'scanRadius');
});
test('Operations follow active selection, outline and shield state', () => {
  assert.deepEqual(
    available('engines', null, true, true, true).map((a) => a.id),
    ['addEngine'],
  );
  assert.equal(available('engines', { kind: 'engine', index: 0 }, false, false, false).length, 4);
  assert.deepEqual(
    available('weapons', null, false, true, true).map((a) => a.id),
    ['placeMount', 'addEmitter', 'addDish'],
  );
  for (const enabled of [true, false]) {
    const ids = available('shield', null, false, true, enabled).map((a) => a.id);
    assert.equal(ids.includes('enableShield'), !enabled);
    assert.equal(ids.includes('disableShield'), enabled);
    assert.equal(
      available('bounds', null, false, enabled, false).some((a) => a.id === 'insertVertex'),
      enabled,
    );
  }
});
test('History keeps an unambiguous selection and rejects unsafe index reuse', () => {
  for (const kind of ['engine', 'vertex'] as const) {
    const s = { kind, index: 1 };
    assert.equal(survivingSelection(s, 2, 2), s);
    assert.equal(survivingSelection(s, 2, 2, kind), null);
    assert.equal(survivingSelection(s, 1, 1), null);
  }
});

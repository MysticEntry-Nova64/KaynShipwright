import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPanels } from '../src/panel-state.ts';
test('Missing, broken or inaccessible preferences open both panels', () => {
  const initial = { tools: true, inspector: true };
  for (const raw of [null, '{', 'null', 'false', '{"tools":"no","inspector":0}']) {
    assert.deepEqual(readPanels({ getItem: () => raw }), initial);
  }
  assert.deepEqual(
    readPanels({
      getItem() {
        throw Error('offline');
      },
    }),
    initial,
  );
});
test('Legacy focus has an open inspector and new flags are independent', () => {
  assert.deepEqual(readPanels({ getItem: (k) => (k.includes('studio') ? 'focus' : null) }), {
    tools: false,
    inspector: true,
  });
  for (const tools of [true, false]) {
    for (const inspector of [true, false]) {
      assert.deepEqual(readPanels({ getItem: () => JSON.stringify({ tools, inspector }) }), {
        tools,
        inspector,
      });
    }
  }
});

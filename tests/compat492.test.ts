import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { parseRecord } = createRequire(import.meta.url)('../native/compat492.cjs');
test('bare mod values require the correct record and owner', () => {
  assert.deepEqual(
    parseRecord(
      '{"addHints":[HIDE_IN_CODEX],"weaponSlotChanges":{"WS 000":{"type":BUILT_IN}},"other":"a:BUILT_IN,"} # [BUILT_IN]',
      'skin',
    ),
    {
      addHints: ['HIDE_IN_CODEX'],
      weaponSlotChanges: { 'WS 000': { type: 'BUILT_IN' } },
      other: 'a:BUILT_IN,',
    },
  );
  assert.deepEqual(
    parseRecord('{"hullMods":["missleracks", militarized_subsystems]}', 'variant').hullMods,
    ['missleracks', 'militarized_subsystems'],
  );
  for (const text of [
    '{"other":BUILT_IN}',
    '{"addHints":[UNKNOWN]}',
    '{"addHints":[HIDE_IN_CODEX],"x":BUILT_IN}',
    '{"addHints":[HIDE_IN_CODEX],"addHints":["HIDE_IN_CODEX"]}',
    '{"addHints":[HIDE_IN_CODEX],"x":1e999}',
  ]) {
    assert.throws(() => parseRecord(text, 'skin'));
  }
  for (const kind of ['variant', 'hull', 'project']) {
    assert.throws(() => parseRecord('{"addHints":[HIDE_IN_CODEX]}', kind));
  }
});

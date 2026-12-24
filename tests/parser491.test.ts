import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { parseShip } = createRequire(import.meta.url)('../native/ship-format.cjs');

test('strict and extended ship documents retain unknown fields and literal comment markers', () => {
  const project = {
    model: {
      mod: '船 // # /* */ ",]',
      locations: [
        [1, -3],
        [4, 0],
      ],
    },
  };
  const strict = JSON.stringify(project);
  assert.deepEqual(parseShip(strict), project);
  assert.deepEqual(parseShip('\ufeff# header\n/* ok */' + strict.slice(0, -1) + ',// end\n}'), project);
  assert.deepEqual(parseShip('['.repeat(5000) + '1' + ']'.repeat(5000)).length, 1);
});

test('both syntax paths reject nonfinite values, malformed data never becomes a project', () => {
  for (const text of ['{"a":[1e400]}', '# ship\n{"a":[1e400,]}']) {
    assert.throws(() => parseShip(text), /nonfinite/);
  }
  for (const text of ['', '{', '/*', '[1,,]', '{"k":NaN}']) {
    assert.throws(() => parseShip(text));
  }
});

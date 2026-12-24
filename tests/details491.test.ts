import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { detailSlot } = createRequire(import.meta.url)('../native/picker-details.cjs');

test('only identical content at the same path can reuse a detail snapshot', () => {
  const slot = detailSlot();
  let calls = 0;
  const read = (file: string, text: string) =>
    slot.read(file, Buffer.from(text), () => ({ summary: ++calls }));
  assert.equal(read('a', 'one').summary, 1);
  assert.equal(read('a', 'one').summary, 1);
  assert.equal(read('a', 'two').summary, 2);
  assert.equal(read('b', 'two').summary, 3);
  slot.clear();
  assert.equal(read('b', 'two').summary, 4);
  assert.throws(() =>
    slot.read('b', Buffer.from('bad'), () => {
      throw Error('bad');
    }),
  );
  assert.equal(read('b', 'two').summary, 5);
  const large = 'a'.repeat(524289);
  assert.notEqual(read('b', large), read('b', large));
});

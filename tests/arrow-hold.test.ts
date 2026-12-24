import test from 'node:test';
import assert from 'node:assert/strict';
import { ArrowHold } from '../src/arrow-hold.ts';
import { History, fromShip } from '../src/core.ts';
import fs from 'node:fs';
test('hold continues only the exact target and current history item', () => {
  const h = new ArrowHold<object>();
  let item = {},
    writes = 0;
  const move = (repeat: boolean, target = 'A', ok = true) =>
    h.move(
      'ArrowUp',
      repeat,
      target,
      1,
      () => item,
      (previous) => {
        if (!ok) {
          return false;
        }
        if (previous) {
          assert.equal(previous, item);
        }
        item = {};
        writes++;
        return true;
      },
    );
  assert.equal(move(true), undefined);
  assert.equal(move(false), 1);
  assert.equal(move(true), 2);
  h.release('Shift');
  assert.equal(move(true), 3);
  h.release('ArrowUp');
  assert.equal(move(true), undefined);
  assert.equal(move(false), 1);
  assert.equal(move(false), 1);
  assert.equal(move(true, 'B'), undefined);
  assert.equal(move(true), undefined);
  move(false);
  item = {};
  assert.equal(move(true), undefined);
  move(false);
  assert.equal(move(true, 'A', false), undefined);
  assert.equal(move(true), undefined);
  assert.equal(writes, 7);
});
test('history protects the baseline and branches, and snapshot copies survive repeated movement', () => {
  const p = fromShip(
    JSON.parse(fs.readFileSync(new URL('../assets/verdant.ship', import.meta.url), 'utf8')),
    'data:image/png;base64,AA==',
  );
  const h = new History(p);
  assert.throws(() => h.replaceTip(h.items[0], p));
  h.push(p);
  const first = h.items[1];
  for (let i = 0; i < 120; i++) {
    p.hull.shieldRadius = i;
    h.replaceTip(h.items[1], p);
  }
  assert.equal(h.items.length, 2);
  assert.throws(() => h.replaceTip(first, p));
  p.hull.shieldRadius = 1;
  assert.equal(h.items[1].hull.shieldRadius, 119);
  h.push(p);
  h.undo();
  assert.throws(() => h.replaceTip(h.items[1], p));
  assert.equal(h.redo()!.hull.shieldRadius, 1);
});

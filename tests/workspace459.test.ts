import test from 'node:test';
import assert from 'node:assert/strict';
import { History, type Project } from '../src/core.ts';
import { TabContext } from '../src/tab-context.ts';
import fs from 'node:fs';
function load(): Project {
  const p: Project = JSON.parse(fs.readFileSync('tests/legacy436.json', 'utf8'));
  const slots = p.hull.weaponSlots;
  for (let i = 0; i < 1200; i++) {
    slots.push({ ...slots[2], id: 'TEST_' + i, locations: [i, 0] });
  }
  return p;
}
test('flat unchanged slots share only immutable snapshots, nested mod data stays isolated', () => {
  const p = load(),
    s = p.hull.weaponSlots;
  s[0].plugin = { extras: [1] };
  const h = new History(p);
  s[1].locations[0]++;
  h.push(p);
  const a = h.items[0].hull.weaponSlots,
    b = h.items[1].hull.weaponSlots;
  assert.notEqual(a[0], b[0]);
  assert.notEqual(a[1], b[1]);
  assert.equal(a[2], b[2]);
  assert.throws(() => b[2].locations[0]++);
  assert.throws(() => (b[2].size = 'HUGE'));
  (s[0].plugin as any).extras[0] = 42;
  const recovered = h.undo()!;
  assert.deepEqual(recovered.hull.weaponSlots[0].plugin, { extras: [1] });
  recovered.hull.weaponSlots[2].locations[0]++;
  assert.deepEqual(a[2], s[2]);
  assert.deepEqual(h.redo()!.hull.weaponSlots[0].plugin, { extras: [1] });
});
test('replacement tip preserves unknown scalar changes and the branch boundary', () => {
  const p = load(),
    h = new History(p),
    slot = p.hull.weaponSlots[0];
  slot.extra = 'a';
  h.push(p);
  const prev = h.items[1];
  slot.extra = 'b';
  h.replaceTip(prev, p);
  assert.equal(h.items.length, 2);
  assert.throws(() => h.replaceTip(prev, p));
  assert.equal(h.undo()!.hull.weaponSlots[0].extra, undefined);
  assert.equal(h.redo()!.hull.weaponSlots[0].extra, 'b');
  h.undo();
  delete slot.extra;
  h.push(p);
  assert.equal(h.redo(), null);
});
test('document context is one-use and rejects different tools, owners and revisions', () => {
  const x = new TabContext(),
    d = { session: { revision: 1 }, tool: 'engines' };
  const save = () => x.save(d, { kind: 'engine', index: 0 }, []);
  save();
  assert.equal(x.take({ ...d }), undefined);
  assert.equal(x.take(d)?.selection?.kind, 'engine');
  assert.equal(x.take(d), undefined);
  save();
  d.session.revision++;
  assert.equal(x.take(d), undefined);
  save();
  d.tool = 'shield';
  assert.equal(x.take(d), undefined);
});

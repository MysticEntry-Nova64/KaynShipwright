import test from 'node:test';
import assert from 'node:assert/strict';
import { CanvasFrame } from '../src/canvas-frame.ts';

class Item {
  children: Item[] = [];
  parentNode: Item | null = null;
  attrs = new Map();
  get nextSibling() {
    return this.parentNode?.children[this.parentNode.children.indexOf(this) + 1] ?? null;
  }
  remove() {
    if (this.parentNode) {
      this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1);
    }
    this.parentNode = null;
  }
  insertBefore(n: Item, b: Item | null) {
    n.remove();
    this.children.splice(b ? this.children.indexOf(b) : this.children.length, 0, n);
    n.parentNode = this;
  }
  replaceChildren() {
    for (const c of [...this.children]) {
      c.remove();
    }
  }
  getAttributeNames() {
    return [...this.attrs.keys()];
  }
  getAttribute(k: string) {
    return this.attrs.get(k);
  }
  setAttribute(k: string, v: string) {
    this.attrs.set(k, v);
  }
  removeAttribute(k: string) {
    this.attrs.delete(k);
  }
}
function setup(t) {
  globalThis.document = { createElementNS: () => new Item() };
  t.after(() => delete globalThis.document);
  const root = new Item(),
    image = new Item();
  root.insertBefore(image, null);
  const frame = new CanvasFrame(root);
  frame.begin(true);
  return { frame, root, image };
}
test('retains unrelated group and removes a stale shape in drawing order', (t) => {
  const { frame: f, root: r, image: i } = setup(t);
  const old = f.element('line', { x: 5 }),
    a = f.group('A', 's', {});
  f.finish(i);
  f.begin(false);
  const b = f.group('B', 's', {});
  assert.equal(f.marker('A', 's'), a);
  f.finish(i);
  assert.equal(old.parentNode, null);
  assert.deepEqual(r.children, [i, b, a]);
});
test('new document invalidates markers and changed stamps redraw only affected children', (t) => {
  const { frame: f, image: i } = setup(t);
  const a = f.group('A', 'old', { class: 'x' });
  f.finish(i);
  f.begin(false);
  assert.equal(f.marker('A', 'new'), undefined);
  assert.equal(f.group('A', 'new', {}), a);
  assert.equal(a.getAttribute('class'), undefined);
  f.finish(i);
  f.begin(true);
  assert.equal(f.marker('A', 'new'), undefined);
});
test('duplicate imported keys stay distinct', (t) => {
  const { frame: f, root: r, image: i } = setup(t);
  const a = f.group('A', 'a', {}),
    b = f.group('A', 'a', {});
  f.finish(i);
  assert.notEqual(a, b);
  assert.equal(r.children.length, 3);
  f.begin(false);
  f.marker('A', 'a');
  f.finish(i);
  assert.equal(b.parentNode, null);
});

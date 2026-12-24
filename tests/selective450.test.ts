import test from 'node:test';
import assert from 'node:assert/strict';
import { patch, write } from '../src/svg-patch.ts';

function fixture() {
  const attrs = new Map<string, string>();
  const writes: string[] = [];
  const element = {
    getAttribute(k: string) {
      return attrs.get(k) ?? null;
    },
    setAttribute(k: string, v: string) {
      writes.push(k);
      attrs.set(k, v);
    },
    removeAttribute(k: string) {
      writes.push('-' + k);
      attrs.delete(k);
    },
  } as unknown as Element;
  return { element, attrs, writes };
}
test('a repeated patch does not touch the DOM and a single coordinate has a single write', () => {
  const { element: e, writes } = fixture();
  patch(e, { x: 20, y: -20 });
  for (let i = 0; i < 1000; i++) {
    patch(e, { x: '20', y: -20 });
  }
  patch(e, { x: 21, y: -20 });
  assert.deepEqual(writes, ['x', 'y', 'x']);
});
test('remove only attributes owned by the part and preserve independent presentation state', () => {
  const { element: e, attrs, writes } = fixture();
  attrs.set('visibility', 'hidden');
  attrs.set('transform', 'translate(5 6)');
  patch(e, { x: 0, stroke: 'blue' });
  patch(e, { x: 0 });
  assert.deepEqual(writes, ['x', 'stroke', '-stroke']);
  assert.equal(attrs.get('visibility'), 'hidden');
  assert.equal(attrs.get('transform'), 'translate(5 6)');
});
test('writes recover from external changes and do not cross element identities', () => {
  const one = fixture(),
    two = fixture();
  for (const n of [one, two]) {
    write(n.element, 'd', 'M0 0');
  }
  one.attrs.set('d', 'M1 1');
  for (const n of [one, two]) {
    write(n.element, 'd', 'M0 0');
  }
  assert.equal(one.attrs.get('d'), 'M0 0');
  assert.equal(one.writes.length, 2);
  assert.equal(two.writes.length, 1);
});

import { Viewport } from '../src/viewport.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
test('two boxes share only relative measurements until eviction or layout change', () => {
  let box = 'A',
    reads = 0,
    scale = 2;
  const v = new Viewport({
    getAttribute: () => box,
    clientWidth: 100,
    clientHeight: 100,
    getScreenCTM() {
      reads++;
      return { a: scale, e: 0, f: 0 };
    },
    getBoundingClientRect: () => ({ width: 100, height: 100, left: 0, top: 0 }),
  } as unknown as SVGSVGElement);
  v.size(0, 0);
  const a = v.read();
  box = 'B';
  v.read();
  box = 'A';
  assert.equal(v.read(), a);
  assert.equal(reads, 2);
  box = 'C';
  v.read();
  box = 'B';
  v.read();
  assert.equal(reads, 4);
  scale = 5;
  v.size(1, 0);
  assert.equal(v.read()?.scale, 5);
  box = 'C';
  assert.equal(v.read()?.scale, 5);
  v.invalidate();
  scale = 0;
  assert.equal(v.read(), undefined);
});

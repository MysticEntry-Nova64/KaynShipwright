import test from 'node:test';
import assert from 'node:assert/strict';
import { Viewport, previewQueue } from '../src/viewport.ts';

test('relative viewport survives a translated surface and refreshes on zoom, resize and panel changes', () => {
  let scale = 2,
    left = 40,
    width = 600,
    box = '0 0 300 200',
    reads = 0;
  const v = new Viewport({
    getAttribute: () => box,
    get clientWidth() {
      return width;
    },
    clientHeight: 400,
    getScreenCTM() {
      reads++;
      return { a: scale, e: left + 50, f: 18 };
    },
    getBoundingClientRect: () => ({ width, height: 400, left, top: 10 }),
  } as unknown as SVGSVGElement);
  v.size(0, 0);
  const a = v.read();
  assert.deepEqual(a, { scale: 2, view: { x: -46, y: -4, w: 592, h: 392 } });
  left = 800;
  for (let i = 0; i < 500; i++) {
    assert.equal(v.read(), a);
  }
  assert.equal(reads, 1);
  scale = 4;
  box = '0 0 150 100';
  assert.equal(v.read()?.scale, 4);
  width = 800;
  v.invalidate();
  assert.equal(v.read()?.view.w, 792);
  width = 950;
  assert.equal(v.size(150, 0).width, 950);
  assert.equal(v.read()?.view.w, 942);
  scale = 0;
  v.invalidate();
  assert.equal(v.read(), undefined);
  scale = 1;
  assert.equal(v.read()?.scale, 1);
});
test('many preview requests paint latest state once, including request id zero', () => {
  const pending: (() => void)[] = [],
    seen: number[] = [];
  let model = 0;
  const q = previewQueue(
    () => seen.push(model),
    (cb) => pending.push(cb) - 1,
    () => {},
  );
  for (let n = 0; n < 100; n++) {
    model++;
    q.schedule();
  }
  assert.equal(pending.length, 1);
  pending[0]();
  pending[0]();
  assert.deepEqual(seen, [100]);
  q.schedule();
  model++;
  pending[1]();
  assert.deepEqual(seen, [100, 101]);
});
test('a late callback cannot overwrite a commit, cancellation or another document', () => {
  const callbacks: (() => void)[] = [],
    cancelled: number[] = [];
  let count = 0;
  const q = previewQueue(
    () => count++,
    (cb) => callbacks.push(cb) - 1,
    (i) => cancelled.push(i),
  );
  q.schedule();
  q.clear();
  q.clear();
  q.schedule();
  callbacks[0]();
  assert.equal(count, 0);
  callbacks[1]();
  assert.equal(count, 1);
  assert.deepEqual(cancelled, [0]);
});

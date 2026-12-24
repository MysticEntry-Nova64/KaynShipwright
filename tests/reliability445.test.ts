import test from 'node:test';
import assert from 'node:assert/strict';
import { previewBurst } from '../src/preview-burst.ts';
import { releaseSurface, sizeSurface, retainImages } from '../src/surfaces.ts';
test('isolated zoom previews apply immediately; bursts keep only the latest', async (t) => {
  let time = 0;
  const log: number[] = [];
  const q = previewBurst<number>(
    (x) => log.push(x),
    10,
    () => time,
  );
  t.after(q.cancel);
  q.request(110);
  time++;
  q.request(125);
  time++;
  q.request(150);
  assert.deepEqual(log, [110]);
  await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(log, [110, 150]);
  q.request(90);
  q.request(80);
  q.cancel();
  await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(log, [110, 150, 90]);
});
test('surface cleanup drops obsolete callbacks and preserves active pictures', () => {
  const make = () =>
    ({
      src: 'data:image/png;base64,fixture',
      onload: () => {},
      onerror: () => {},
      removeAttribute(name: string) {
        assert.equal(name, 'src');
        Object.assign(this, { src: '' });
      },
    }) as unknown as HTMLImageElement;
  const a = make(),
    b = make(),
    images = new Map([
      ['a', a],
      ['b', b],
    ]);
  retainImages(images, new Set(['a']));
  assert.equal(images.size, 1);
  assert.ok(a.onload);
  assert.ok(a.src);
  assert.match(b.src, /^data:image\/gif;base64,/);
  assert.equal(b.onload, null);
  assert.equal(b.onerror, null);
  const canvas = { width: 0, height: 0, clientWidth: 320, clientHeight: 250 } as HTMLCanvasElement;
  assert.equal(sizeSurface(canvas), true);
  assert.equal(sizeSurface(canvas), false);
  releaseSurface(canvas, images);
  releaseSurface(canvas, images);
  assert.equal(canvas.height, 0);
  assert.equal(canvas.width, 0);
  assert.equal(images.size, 0);
  assert.equal(a.onload, null);
  assert.equal(sizeSurface(canvas), true);
});

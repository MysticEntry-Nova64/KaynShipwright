import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contains, extent, turn, rotate } from '../src/transforms.ts';
import { fresh, geometry, recover, pngSize } from '../src/reference-model.ts';
test('shared rotation, wrapped angle, center fallback and asymmetric rotated hit box', () => {
  assert.equal(turn(350, 0, -80, 80, 0), 80);
  assert.equal(turn(20, 0, 0, -40, 1), 340);
  assert.equal(turn(30, 80, 0, 0, 1), undefined);
  for (let a = 0; a < 6.28; a += 0.1) {
    const [x, y] = rotate(10, 5, a);
    assert.ok(contains(x, y, a, -2, -1, 13, 7));
    assert.ok(!contains(x * 2, y * 2, a, -2, -1, 13, 7));
  }
});
test('scaled off-center reference uses same pivot and vertical convention in SVG and fit', () => {
  const frame = { width: 10, height: 20, center: [2, 5] };
  const p = { ...fresh('b'), x: 3, y: 7, angle: 90, scale: 2 };
  const [w, h] = extent(frame, p);
  assert.ok(Math.abs(w - 33) < 1e-8 && Math.abs(h - 11) < 1e-8);
  assert.deepEqual(geometry(frame, frame, p), {
    x: 1,
    y: -22,
    width: 20,
    height: 40,
    transform: 'rotate(90 5 8)',
  });
});
test('older workspace, dangling links and invalid transformations do not replace valid layers', () => {
  const ids = ['a', 'b'];
  assert.equal(recover(undefined, ids).size, 0);
  const p = { ...fresh('b'), locked: true };
  const raw = [
    {
      owner: 'a',
      shown: false,
      layers: [
        p,
        fresh('a'),
        fresh('gone'),
        { ...p, x: Infinity },
        { ...p, scale: 0 },
        { ...p, angle: -1 },
        { ...p, opacity: 101 },
        fresh(''),
      ],
    },
  ];
  assert.deepEqual(recover(raw, ids).get('a'), { shown: false, layers: [p] });
  assert.equal(recover([{ owner: 'a', layers: Array(20).fill(p) }], ids).get('a')!.layers.length, 16);
  assert.equal(pngSize(new Uint8Array(33)), undefined);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { masks } = createRequire(import.meta.url)('../native/phase-glow.cjs');
const side = 101,
  at = (x: number, y: number) => 4 * (y * side + x);
function sheet() {
  const b = Buffer.alloc(side * side * 4, 100);
  for (let i = 3; i < b.length; i += 4) {
    b[i] = 255;
  }
  return b;
}
test('interior accents have narrow highlights, broader falloff and no background leakage', () => {
  const b = sheet();
  b.set([0, 155, 255, 255], at(50, 50));
  b.fill(0, at(51, 50), at(52, 50));
  const [rim, glow] = masks(b, side, side);
  for (const m of [rim, glow]) {
    assert(m[at(50, 50)] > 0);
    for (const x of [0, 20, 51, 100]) {
      assert.equal(m.readUInt32LE(at(x, 50)), 0);
    }
    assert.equal(m[at(50, 49)], m[at(50, 51)]);
  }
  assert.equal(rim[at(48, 50)], 0);
  assert(glow[at(48, 50)] > 0);
});
test('unbroken neutral and saturated fills keep their interiors dark', () => {
  for (const b of [sheet(), Buffer.from([0, 0, 255, 255])]) {
    const src = b.length === 4 ? Buffer.alloc(side * side * 4, b) : b;
    for (const m of masks(src, side, side)) {
      assert.equal(m[at(50, 50)], 0);
      assert(m[at(0, 50)] > 0);
    }
  }
});
test('empty sprite stays transparent and asymmetric buffers do not wrap', () => {
  for (const m of masks(Buffer.alloc(320), 4, 20)) {
    assert(m.every((v: number) => !v));
  }
  const src = sheet();
  src.set([0, 155, 255, 255], at(100, 50));
  for (const m of masks(src, side, side)) {
    assert.equal(m[at(0, 51)], 0);
  }
});

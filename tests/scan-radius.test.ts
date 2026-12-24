import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverage, fitScan } from '../src/scan-radius.ts';
import { checkDesign } from '../src/navigation.ts';
import { fromShip, clone } from '../src/core.ts';
import { readFileSync } from 'node:fs';
const example = () =>
  fromShip(JSON.parse(readFileSync('assets/verdant.ship', 'utf8')), 'data:image/png;base64,abc');
test('fit uses longest vertex distance and rounds out to one decimal', () => {
  const p = example();
  Object.assign(p.hull, {
    shieldRadius: 0,
    shieldCenter: [100, 12],
    bounds: [0, 0, 10, 0, 10, 10],
    collisionRadius: 14,
  });
  const c = coverage(p.hull)!;
  assert.ok(c.outsideHull && !c.outsideShield);
  assert.equal(c.recommendation, 14.2);
  const expected = clone(p);
  expected.hull.collisionRadius = 14.2;
  assert.ok(fitScan(p));
  assert.deepEqual(p, expected);
  assert.equal(fitScan(p), false);
});
test('offset shield drives coverage even when the hull is already inside', () => {
  const h = example().hull;
  Object.assign(h, {
    bounds: [3, 4, 0, 4, 0, 0],
    shieldRadius: 130,
    shieldCenter: [3, -4],
    collisionRadius: 130,
  });
  const c = coverage(h)!;
  assert.equal(c.recommendation, 135);
  assert.equal(c.outsideHull, false);
  assert.equal(c.outsideShield, true);
  h.collisionRadius = 135;
  assert.equal(coverage(h)?.warning, '');
});
test('combined failures give one navigable nonblocking warning, clearing after fit', () => {
  const p = example();
  Object.assign(p.hull, {
    shieldRadius: 10,
    shieldCenter: [0, 0],
    bounds: [0, 0, 30, 0, 10, 10],
    collisionRadius: 2,
  });
  const r = checkDesign(p);
  assert.equal(r.errors.length, 0);
  assert.equal(r.lines.filter((a) => a.action?.id === 'scanRadius').length, 1);
  assert.equal(r.lines.length, r.errors.length + r.warnings.length);
  assert.ok(fitScan(p));
  assert.equal(
    checkDesign(p).lines.some((a) => a.action?.id === 'scanRadius'),
    false,
  );
});
test('absent outline, zero shield and larger manual radius stay unchanged', () => {
  const p = example();
  Object.assign(p.hull, { bounds: [], shieldRadius: 0, shieldCenter: [100, 0], collisionRadius: 0 });
  assert.equal(coverage(p.hull)?.hasBounds, false);
  assert.equal(fitScan(p), false);
  p.hull.collisionRadius = 500;
  p.hull.shieldRadius = 12;
  assert.equal(fitScan(p), false);
  assert.equal(p.hull.collisionRadius, 500);
});
test('malformed coordinates and overflow never produce a fit', () => {
  const p = example();
  p.hull.bounds = [0, 0, 4];
  assert.equal(fitScan(p), false);
  p.hull.bounds = [0, 0, NaN, 2, 1, 1];
  assert.equal(fitScan(p), false);
  p.hull.bounds = [];
  p.hull.shieldRadius = Number.MAX_VALUE;
  p.hull.shieldCenter = [Number.MAX_VALUE, 0];
  assert.equal(fitScan(p), false);
});

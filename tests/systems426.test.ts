import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { systems, systemFields, readSystems } from '../src/systems.ts';
const require = createRequire(import.meta.url);
const { masks } = require('../native/phase-glow.cjs');
test('CSV round trips system independently of defense including zero cost', () => {
  for (const id of [undefined, ...Object.keys(systems)]) {
    for (const d of [undefined, { id: 'phasecloak', cost: 0, upkeep: 0.04 }, { id: 'damper' }]) {
      const p: any = {},
        q: any = {};
      if (id) {
        p.systemId = id;
      }
      if (d) {
        p.specialDefense = d;
      }
      const fields: any = systemFields(p);
      readSystems(q, (k: string) => String(fields[k] ?? ''));
      assert.deepEqual(q, p);
    }
  }
});
test('reject ambiguous defense and unsupported or invalid settings', () => {
  for (const p of [
    { systemId: 'constructor' },
    { specialDefense: { id: 'unknown' } },
    { specialDefense: { id: 'damper' }, defense: { type: 'OMNI' } },
    ...[NaN, Infinity, -0.1, 1.1].map((cost) => ({
      specialDefense: { id: 'phasecloak', cost, upkeep: 0.04 },
    })),
  ]) {
    assert.throws(() => systemFields(p as any));
  }
});
test('phase masks preserve transparency, dimensions and source', () => {
  const b = Buffer.alloc(36, 255);
  b.fill(0, 0, 4);
  const src = Buffer.from(b),
    [rim, fill] = masks(src, 3, 3);
  assert.deepEqual(src, b);
  for (const a of [rim, fill]) {
    assert.equal(a.length, 36);
    assert.equal(a.readUInt32LE(0), 0);
    assert(a[7] > 0);
  }
  assert(rim[7] > rim[19]);
  assert.throws(() => masks(b, 4, 4));
});

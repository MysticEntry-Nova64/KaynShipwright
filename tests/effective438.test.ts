import test from 'node:test';
import assert from 'node:assert/strict';
import { templates } from '../src/statistics.ts';
import { effective, schedule } from '../src/campaign-effects.ts';
const base = Object.freeze({ ...templates.DESTROYER.values, cargo: 105 });
const trip = { distance: 40, days: 30, deployments: 3, cargo: 0 };
const run = (id: string) => effective(base, 'DESTROYER', id);
test('RC10 Kestrel control and independent scenarios', () => {
  assert.deepEqual(run('base'), base);
  for (const [id, k, n] of [
    ['cargo', 'cargo', 165],
    ['sCargo', 'cargo', 225],
    ['crew', 'max crew', 160],
    ['tanks', 'fuel', 120],
    ['navigation', 'max burn', 10],
    ['drive', 'max burn', 11],
    ['sEfficiency', 'min crew', 35],
    ['mix', 'fuel', 120],
  ] as const) {
    assert.equal(run(id)[k], n);
  }
  assert.throws(() => run('constructor'));
  assert.equal(base.cargo, 105);
});
test('one deployment costs 12 points, maintenance and repairs distinct', () => {
  const x = schedule(base, { ...trip, days: 3, deployments: 1 }, 5);
  assert.deepEqual([x.low, x.end, x.recovery, x.total, x.space, x.days], [58, 70, 10, 16, 89, 2.4]);
  const y = schedule(run('efficiency'), trip, 5);
  assert.deepEqual([y.days, y.total, y.fuel, y.space], [1.6, 43, 64, 62]);
});
test('unrecoverable readiness and impossible cadence', () => {
  const x = schedule({ ...base, 'cr %/day': 0 }, { ...trip, deployments: 6 }, 0);
  assert.ok(x.alerts.includes('Readiness exhausted'));
  assert.equal(x.days, null);
  assert.equal(schedule(base, { ...trip, deployments: 0 }, 0).end, 70);
  assert.equal(schedule(base, { ...trip, days: 3, deployments: 2 }, 0).end, 61);
  assert.throws(() => schedule(base, trip, -1));
  assert.equal(schedule(base, { ...trip, deployments: 10000000 }, 0).end, 0);
});

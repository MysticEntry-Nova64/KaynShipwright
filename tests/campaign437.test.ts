import test from 'node:test';
import assert from 'node:assert/strict';
import { plan, fromRecord, operational, tripError } from '../src/campaign.ts';
import { templates } from '../src/statistics.ts';
const stats = { ...templates.DESTROYER.values, cargo: 105 };
const trip = { days: 30, distance: 40, deployments: 3, cargo: 0 };
test('Kestrel base planning and reserves', () => {
  const projection = plan(stats, trip);
  assert.deepEqual(
    [
      projection.fuel,
      projection.short,
      projection.range,
      projection.idle,
      projection.recovery,
      projection.total,
      projection.space,
      projection.days,
      projection.endurance,
    ],
    [80, 20, 30, 10, 30, 40, 65, 2.4, 225],
  );
  assert.deepEqual(projection.alerts, ['Refuel en route']);
});
test('limited fleet, short crew and fractional supply reserve', () => {
  const projection = plan(stats, { ...trip, days: 1, cargo: 75, crew: 1, fleet: 10 });
  assert.equal(projection.space, -1);
  assert.equal(projection.burn, 9);
  assert.equal(projection.alerts.length, 5);
  assert.equal(plan(stats, { ...trip, fleet: 7 }).burn, 7);
});
test('zero rates and bad inputs', () => {
  const projection = plan({ ...stats, 'fuel/ly': 0, 'supplies/mo': 0, 'cr %/day': 0 }, trip);
  assert.deepEqual([projection.range, projection.endurance, projection.days], [null, null, null]);
  for (const invalidInput of [
    { distance: NaN },
    { days: -1 },
    { cargo: Infinity },
    { crew: 0.1 },
    { deployments: 0.2 },
    { fleet: 0 },
  ]) {
    assert.ok(tripError({ ...trip, ...invalidInput }));
  }
});
test('complete hull record only', () => {
  const ship_data = Object.fromEntries(operational.map((field) => [field, String(stats[field])]));
  const read = (hull = {}, extra = {}) =>
    fromRecord(
      JSON.stringify({
        hull: { hullSize: 'DESTROYER', ...hull },
        ship_data: { ...ship_data, ...extra },
      }),
    );
  assert.equal(read().cargo, 105);
  assert.throws(() => read({ weaponSlots: [{ type: 'STATION_MODULE' }] }));
  assert.throws(() => read({ hullSize: 'FIGHTER' }));
  assert.throws(() => read({}, { cargo: '' }));
  assert.throws(() => read({}, { 'min crew': '101' }));
});

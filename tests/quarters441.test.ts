import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { storagePlan } from '../src/section-cargo.ts';
import { plan, tripError } from '../src/campaign.ts';
import { values } from '../src/statistics.ts';
const req = createRequire(import.meta.url);
const { compile } = req('../assembly-export.cjs');
const fixture = req('../assembly-example.json');
const base = fixture.base;
test('reserve survives any damage order, historic sections stay neutral', () => {
  assert.equal(storagePlan(base, fixture.parts).berths.allocated, 0);
  const parts = [
    { key: 8, berths: 80, cargo: 50 },
    { key: 3, berths: 60, fuel: 20 },
  ];
  for (let i = 0; i < 100; i++) {
    const m = storagePlan(base, parts.reverse(), new Set(i % 2 ? [3] : [8, 3]));
    assert.equal(m.berths.fixed, 60);
    assert.equal(m.berths.available, i % 2 ? 140 : 60);
    assert.equal(m.cargo.available, i % 2 ? 850 : 800);
    assert.equal(m.fuel.available, 110);
  }
});
test('invalid quarters cannot export, including below minimum', async () => {
  for (const berths of [141, -1, 1.5, '100', null, Infinity, NaN]) {
    const d = structuredClone(fixture);
    d.parts[0].berths = berths;
    await assert.rejects(compile(d), /berths/);
  }
});
test('berths only or mixed, no inventory or crew loss edits', async () => {
  for (const effects of [true, false]) {
    for (const cargo of [0, 20]) {
      for (const fuel of [0, 10]) {
        const d = structuredClone(fixture);
        d.effects = effects;
        Object.assign(d.parts[1], { fuel, cargo, berths: 140 });
        const { files, ns } = await compile(d);
        const text = files.get('data/hullmods/Hold_' + ns + '.java');
        assert.match(text, /VANE_2.*return 140;/);
        assert.doesNotMatch(text, /BERTH_MAP|addCrew|removeCrew|Marines|CrewLoss|getMinCrewMod/);
      }
    }
  }
});
test('shared berths and operating crew remain distinct', () => {
  const b = values(base),
    t = { cargo: 0, distance: 0, days: 1, deployments: 0, marines: 140 };
  assert.equal(plan(b, t).staff.free, 0);
  const both = plan(b, { ...t, crew: 30, marines: 180 });
  assert.equal(both.staff.short, 30);
  assert.equal(both.staff.free, -10);
  assert.equal(both.alerts.length, 2);
  for (const marines of [NaN, -1, 2.1, Infinity]) {
    assert.ok(tripError({ ...t, marines }));
  }
});

test('RC10 overcrowding costs are counted once and capped independently', () => {
  const b = values(base),
    t = { cargo: 0, distance: 0, days: 30, deployments: 0, crew: 95, marines: 135 };
  const x = plan(b, t),
    z = plan(b, { ...t, marines: 0 });
  assert.equal(x.staff.daily, 3);
  assert.equal(x.total - z.total, 90);
  assert.equal(z.space - x.space, 90);
  assert.equal(plan(b, { ...t, marines: 705 }).staff.daily, 50);
  assert.equal(plan(b, { ...t, marines: 106 }).staff.daily, 0.1);
});

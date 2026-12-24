import { invalid, type Values } from './statistics.ts';
export const operational = [
  'min crew',
  'max crew',
  'cargo',
  'fuel',
  'fuel/ly',
  'max burn',
  'supplies/mo',
  'supplies/rec',
  'fleet pts',
  'CR to deploy',
  'cr %/day',
  'peak CR sec',
  'CR loss/sec',
  'base value',
] as const;
export type Ops = Pick<Values, (typeof operational)[number]>;
export type Trip = {
  distance: number;
  days: number;
  deployments: number;
  crew?: number;
  marines?: number;
  cargo: number;
  fleet?: number;
};
export function fromRecord(recordText: string): Ops {
  const { ship_data: shipData, hull } = JSON.parse(recordText);
  if (
    !shipData ||
    !hull ||
    !['FRIGATE', 'DESTROYER', 'CRUISER', 'CAPITAL_SHIP'].includes(hull.hullSize) ||
    hull.weaponSlots?.some((slot: { type: string }) => slot.type === 'STATION_MODULE')
  ) {
    throw Error('Choose a standard ship with a complete campaign record.');
  }
  const pairs = operational.map((field) => {
    const raw = shipData[field],
      numericValue = Number(raw);
    if (typeof raw !== 'string' || !raw.trim() || invalid(field, numericValue)) {
      throw Error('Missing or unsupported ' + field + '. Choose a different hull.');
    }
    return [field, numericValue];
  });
  const result = Object.fromEntries(pairs) as Ops;
  if (result['max crew'] < result['min crew']) {
    throw Error('Crew limits conflict.');
  }
  return result;
}
export function tripError(trip: Trip) {
  for (const field of ['days', 'distance', 'deployments', 'cargo'] as const) {
    if (!Object.hasOwn(trip, field)) {
      return 'Check ' + field + ' · missing trip value.';
    }
  }
  for (const [field, value] of Object.entries(trip)) {
    if ((field === 'crew' || field === 'marines' || field === 'fleet') && value === undefined) {
      continue;
    }
    const whole = field === 'deployments' || field === 'crew' || field === 'marines';
    const minimum = field === 'fleet' ? 1 : 0;
    if (
      !Number.isFinite(value) ||
      value < minimum ||
      value > 10000000 ||
      (whole && !Number.isInteger(value))
    ) {
      const expected = whole ? 'whole numbers' : field === 'fleet' ? 'a burn level' : 'numbers';
      return 'Check ' + field + ' · use ' + expected + ' from ' + minimum + ' to 10,000,000.';
    }
  }

  return undefined;
}
// Personnel share berths. Only crew meet the operating requirement.
export function staffing(stats: Ops, trip: Trip) {
  const minimum = stats['min crew'],
    crew = trip.crew ?? minimum,
    marines = trip.marines ?? 0;
  const free = stats['max crew'] - crew - marines;
  // RC10 settings.json, solo projection. A fleet pools spare berths.
  const daily = Math.min(50, Math.max(0, -free) / 10);
  return { crew, marines, minimum, free, daily, short: Math.max(0, minimum - crew) };
}
export function plan(stats: Ops, trip: Trip, extra = 0) {
  const error = tripError(trip);
  if (error) {
    throw Error(error);
  }
  const rate = stats['fuel/ly'],
    month = stats['supplies/mo'],
    cr = stats['CR to deploy'],
    restore = stats['cr %/day'];
  const fuel = trip.distance * rate,
    idle = (trip.days * month) / 30,
    recovery = trip.deployments * stats['supplies/rec'];
  const days = restore ? cr / restore : cr ? null : 0;
  const staff = staffing(stats, trip),
    overcrowding = staff.daily * trip.days;
  const total = idle + recovery + extra + overcrowding;
  const short = Math.max(0, fuel - stats.fuel),
    space = stats.cargo - trip.cargo - Math.ceil(total - 1e-9);
  const alerts: string[] = [];
  if (short > 1e-8) {
    alerts.push('Refuel en route');
  }
  if (space < 0) {
    alerts.push('Reduce cargo or resupply');
  }
  if (staff.short) {
    alerts.push(staff.short + ' crew short');
  }
  if (staff.free < 0) {
    alerts.push('Short by ' + -staff.free + (staff.free === -1 ? ' berth' : ' berths'));
  }
  if (trip.fleet && trip.fleet > stats['max burn']) {
    alerts.push('Slower than fleet');
  }
  if (trip.deployments && (days === null || days * trip.deployments > trip.days)) {
    alerts.push('Allow more recovery time');
  }
  const upkeep = month + staff.daily * 30;
  const endurance = upkeep
    ? (Math.max(0, stats.cargo - trip.cargo - recovery - extra) * 30) / upkeep
    : null;
  return {
    staff,
    endurance,
    rate,
    range: rate ? stats.fuel / rate : null,
    fuel,
    idle,
    recovery,
    total,
    overcrowding,
    space,
    short,
    days,
    alerts,
    burn: Math.min(trip.fleet ?? Infinity, stats['max burn']),
  };
}
export const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });
export function campaignRows(stats: Ops, trip: Trip, extra = 0) {
  const projection = plan(stats, trip, extra),
    formatValue = fmt;
  return [
    ['Fuel required', formatValue(projection.fuel)],
    ['Fuel shortfall', formatValue(projection.short)],
    [
      'Range · full tank',
      projection.range === null ? 'No base fuel use' : formatValue(projection.range) + ' LY',
    ],
    ['Maintenance', formatValue(projection.idle)],
    ['Deployment recovery', formatValue(projection.recovery)],
    ['Supplies · total', formatValue(projection.total)],
    ['Cargo after packing', formatValue(projection.space)],
    [
      'Max upkeep days · packed',
      projection.endurance === null ? 'No upkeep' : formatValue(projection.endurance),
    ],
    [
      'Recovery / deployment',
      projection.days === null ? 'No recovery' : formatValue(projection.days) + ' days',
    ],
    ['Fleet burn limit', formatValue(projection.burn)],
    ['Crew · min / max', formatValue(stats['min crew']) + ' / ' + formatValue(stats['max crew'])],
    ['Cargo capacity', formatValue(stats.cargo)],
    ['Fuel capacity', formatValue(stats.fuel)],
    ['Fuel / LY', formatValue(projection.rate)],
    ['Maximum burn', formatValue(stats['max burn'])],
    ['Supplies / month', formatValue(stats['supplies/mo'])],
    ['Supplies / deployment', formatValue(stats['supplies/rec'])],
    ['Fleet points', formatValue(stats['fleet pts'])],
    ['Deployment CR', formatValue(stats['CR to deploy']) + '%'],
    ['CR recovery / day', formatValue(stats['cr %/day']) + '%'],
    ['Peak time', formatValue(stats['peak CR sec']) + ' s'],
    ['CR loss / s', formatValue(stats['CR loss/sec']) + '%'],
    ['Base value', formatValue(stats['base value']) + ' credits'],
  ];
}

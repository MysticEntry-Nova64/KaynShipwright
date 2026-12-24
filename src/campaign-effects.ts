import { type Ops, type Trip, fmt, plan } from './campaign.ts';
import { classes, type Size } from './statistics.ts';

// These are temporary scenarios on military hulls. Never write projections to the project.
type Rule = { label: string; why: string; apply: (b: Ops, i: number) => void };
function capacity(key: 'cargo' | 'fuel' | 'max crew', label: string, s = false): Rule {
  return {
    label,
    why: 'Larger of class allowance or 30% of base capacity' + (s ? ', doubled for S-mod.' : '.'),
    apply(b, i) {
      b[key] += Math.max([30, 60, 100, 200][i], b[key] * 0.3) * (s ? 2 : 1);
    },
  };
}
function efficiency(mult: number): Rule {
  return {
    label: (mult === 0.7 ? 'S-mod · ' : '') + 'Efficiency Overhaul',
    why:
      (mult === 0.7 ? '30' : '20') +
      '% less fuel, maintenance and minimum crew. 50% faster readiness recovery.',
    apply(b) {
      b['fuel/ly'] *= mult;
      b['supplies/mo'] *= mult;
      b['min crew'] = Math.ceil(b['min crew'] * mult - 1e-8);
      b['cr %/day'] *= 1.5;
    },
  };
}
export const rules: Record<string, Rule> = {
  base: { label: 'No change', why: 'Configured statistics', apply() {} },
  efficiency: efficiency(0.8),
  sEfficiency: efficiency(0.7),
  cargo: capacity('cargo', 'Expanded Cargo Holds'),
  sCargo: capacity('cargo', 'S-mod · Expanded Cargo Holds', true),
  tanks: capacity('fuel', 'Auxiliary Fuel Tanks'),
  crew: capacity('max crew', 'Additional Berthing'),
  drive: {
    label: 'Augmented Drive Field',
    why: 'Adds two burn levels.',
    apply(b) {
      b['max burn'] += 2;
    },
  },
  navigation: {
    label: 'Navigation skill',
    why: 'Matched solo fleet, +1 burn. Other skill effects excluded.',
    apply(b) {
      b['max burn']++;
    },
  },
  mix: {
    label: 'Efficiency + fuel tanks',
    why: 'Efficiency Overhaul and Auxiliary Fuel Tanks together.',
    apply(b, i) {
      rules.efficiency.apply(b, i);
      rules.tanks.apply(b, i);
    },
  },
};
export function effective(base: Ops, size: Size, id: string) {
  const i = classes.indexOf(size);
  if (i < 0 || !Object.hasOwn(rules, id)) {
    throw Error('Unsupported scenario');
  }
  const b = { ...base };
  rules[id].apply(b, i);
  return b;
}
export function schedule(b: Ops, t: Trip, extra: number) {
  if (!Number.isFinite(extra) || extra < 0 || extra > 1e7) {
    throw Error('Invalid repair reserve');
  }
  const x = plan(b, t, extra),
    n = t.deployments,
    loss = b['CR to deploy'],
    rate = b['cr %/day'];
  // Equal spacing, starting on day zero. A closed form keeps large counts bounded.
  const interval = n ? t.days / n : 0,
    deficit = Math.max(0, loss - rate * interval);
  const low = n ? 70 - loss - (n - 1) * deficit : 70;
  const end = Math.max(0, 70 - n * deficit);
  const alerts = x.alerts.slice();
  if (low < 0) {
    alerts.push('Readiness exhausted');
  }
  return {
    ...x,
    alerts,
    interval,
    low,
    end,
    timeline: !n
      ? 'No deployment'
      : low < 0
        ? 'Cannot sustain schedule'
        : '70% → ' + fmt(Math.max(0, low)) + '% low → ' + fmt(end) + '% end',
  };
}

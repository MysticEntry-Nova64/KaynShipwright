import { activeFit } from './component-fit.ts';
import type { Section } from './components.ts';

// Only derive inventory from the current snapshot. Never store a project or infer FPS.
// Reference points from the same structural grid in isolated RC10 combat.
export function scaleAdvice(count: number) {
  if (count >= 160) {
    return 'Stress range. In one RC10 test, 4 simulated seconds took 5.1 s at 160 sections and 18.2 s at 256. Try a copy with fewer separate parts.';
  }
  if (count >= 128) {
    return 'Check smoothness. Our 128 and 144 section grids kept pace with fewer updates. Test your own fleet.';
  }
  return '';
}

export function componentBudget(parts: Section[]) {
  let guns = 0,
    shields = 0,
    vertices = 0,
    armed = 0,
    most = 0;
  const systems: number[] = [],
    outlines: number[] = [];
  for (const { project: p, key } of parts) {
    const count = activeFit(p)?.fits.length ?? 0;
    const points = p.hull.bounds.length / 2;
    guns += count;
    if (count) {
      armed++;
    }
    if (p.defense) {
      shields++;
    }
    if (count || p.defense) {
      systems.push(key);
    }
    vertices += points;
    if (points > most) {
      most = points;
      outlines.length = 0;
    }
    if (points && points === most) {
      outlines.push(key);
    }
  }
  const support = parts
    .filter((p) => p.bank || p.arcShare || p.powerShare || p.capacityShare || p.gunShare)
    .map((p) => p.key);
  const backups = parts.filter((p) => p.backupKey).length;
  const lines = [
    'Armed sections ' + armed + ' / Fitted weapons ' + guns + ' / Shields ' + shields,
    vertices + ' outline points / most on one section ' + most,
  ];
  if (support.length || backups) {
    lines.push('Support sections ' + support.length + ' / Backup links ' + backups);
  }
  if (most && vertices > 0 && most > vertices / 2 && parts.length > 1) {
    lines.push('One section holds most outline points. Inspect it before simplifying.');
  }
  const banks = parts.filter((p) => p.bank);
  if (banks.length) {
    lines.push(
      'Weapon controllers ' +
        banks.length +
        ' / Main hull mounts ' +
        banks.reduce((n, p) => n + p.bank!.slots.length, 0) +
        '. Preview individual losses under section links.',
    );
  }
  if (guns && shields) {
    lines.push(
      'Combat trial: compare idle, sustained fire and simultaneous losses. Debris and shield activity change during combat.',
    );
  }
  const advice = scaleAdvice(parts.length);
  if (advice) {
    lines.push(
      advice +
        ' In a 256-section RC10 test, eight ships with 32 each ran closer to real time than one with 256. Fleet shape and hardware matter.',
    );
  }
  if (guns) {
    lines.push('Fitted weapons can be idle. Test simultaneous fire against a moving target.');
  }
  if (shields) {
    lines.push('Compare shields at rest and under fire. Overloaded sections can lose coverage.');
  }
  return { systems, outlines, support, lines };
}

export function nextContributor(keys: number[], current: number) {
  return keys.length ? keys[(keys.indexOf(current) + 1) % keys.length] : undefined;
}

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

async function inspect(file, details) {
  let stat;
  try {
    stat = await fs.lstat(file, { bigint: true });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
  if (!stat.isFile() || stat.nlink !== 1n || stat.size > 150000000n) {
    throw Error('Choose a different destination for ' + file);
  }
  const bytes = await fs.readFile(file);
  if (details && bytes.length < 6000000) {
    try {
      const model = require('./ship-format.cjs').parseShip(bytes.toString('utf8'));
      const hull = model.hull || model;
      if (typeof hull.hullName === 'string') {
        details.existing = hull.hullName.slice(0, 100);
      }
    } catch {
      details.existing = 'Unrecognized file';
    }
  }
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  return [stat.dev, stat.ino, stat.ctimeNs, stat.mtimeNs, digest].join('/');
}
async function plan(parent, items, mode, decide) {
  const targets = [];
  const reserved = new Set();
  for (const {
    project: { hull },
  } of items) {
    const suffix = mode === 'save' ? '.shipwright.json' : '.ship';
    const file = path.join(parent, hull.hullId + suffix);
    reserved.add(file.toLowerCase());
    try {
      const target = { file, suffix, incoming: hull.hullName };
      target.stamp = await inspect(file, target);
      targets.push(target);
    } catch (error) {
      targets.push({ file, problem: error.message });
    }
  }
  const conflicts = targets.filter((target) => target.stamp);
  if (!conflicts.length) {
    return targets;
  }
  const answers = await decide?.(
    conflicts.map(({ file, incoming, existing }) => ({ file, incoming, existing })),
  );
  if (!answers || answers.length !== conflicts.length) {
    return false;
  }
  for (const [index, target] of conflicts.entries()) {
    const action = answers[index];
    if (action === 'replace') {
      continue;
    }
    if (action === 'skip') {
      target.skip = true;
      continue;
    }
    if (action !== 'copy') {
      return false;
    }
    const stem = target.file.slice(0, -target.suffix.length);
    for (let number = 2; ; number++) {
      const file = stem + '-' + number + target.suffix;
      if (reserved.has(file.toLowerCase()) || (await inspect(file))) {
        continue;
      }
      reserved.add(file.toLowerCase());
      Object.assign(target, { file, stamp: null });
      break;
    }
  }
  return targets;
}
async function publish(temporary, file, expected, bytes) {
  return require('./publication.cjs').publish(temporary, file, expected, inspect, bytes);
}
module.exports = { plan, publish, inspect };

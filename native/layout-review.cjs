const { parseShip } = require('./ship-format.cjs');
const { fromShip, validate } = require('../core-node.cjs');

// Read the original before conversion. Import uses the active sprite.
function reviewLayout(bytes) {
  const hull = parseShip(bytes.toString('utf8'));
  const details = [
    hull.hullName,
    hull.hullSize,
    hull.hullId,
    hull.spriteName,
    (hull.weaponSlots?.length ?? 0) + ' mounts',
    (hull.bounds?.length ?? 0) + ' bounds points',
  ];
  const seen = new Set();
  for (const mount of hull.weaponSlots || []) {
    if (seen.has(mount.id)) {
      details.push('Repeated mount: ' + mount.id);
    }
    seen.add(mount.id);
  }
  let issues;
  try {
    issues = validate(fromShip(hull, 'data:image/png;base64,AA==')).errors;
  } catch (error) {
    issues = [error.message];
  }
  const blocked = issues.length > 0;
  details.push(
    blocked
      ? 'Read only · ' + issues.join(' ')
      : 'Uses your current sprite. Source artwork not checked.',
  );
  return { summary: details.filter(Boolean).join('\n'), blocked };
}
module.exports = { reviewLayout };

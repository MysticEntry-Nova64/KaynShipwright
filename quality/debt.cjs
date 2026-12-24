const assert = require('node:assert/strict');
// Per-file caps deliberately exclude preference rules. Counts cannot identify a
// replacement within the same file, so review changed lines as well.
function counts(items) {
  const totals = {};
  for (const item of items) {
    if (item.severity !== 1 || ['id-length', 'no-undefined'].includes(item.ruleId)) continue;
    const key = item.file + '#' + item.ruleId;
    totals[key] = (totals[key] ?? 0) + 1;
  }
  return totals;
}
function excess(items, limits) {
  return Object.entries(counts(items)).filter(([key, n]) => n > (limits[key] ?? 0));
}
if (require.main === module) {
  const a = { file: 'a.ts', ruleId: 'semi', severity: 1 },
    b = { ...a, file: 'b.ts' };
  const baseline = counts([a]);
  assert.deepEqual(excess([a], baseline), []);
  assert.deepEqual(excess([], baseline), []);
  assert.equal(excess([a, a], baseline).length, 1);
  assert.equal(excess([b], baseline).length, 1);
  assert.equal(excess([{ ...a, ruleId: 'curly' }], baseline).length, 1);
  assert.equal(excess([{ ...a, ruleId: 'no-undefined' }], baseline).length, 0);
}
module.exports = { counts, excess };

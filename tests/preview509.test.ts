import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previewStatus } from '../src/preview-status.ts';
test('Library previews preserve independent blockers and direct each correction without changing input', () => {
  const issues = Object.freeze([
    'bounds: edges intersect or touch.',
    'Mount IDs must be nonempty and unique.',
    'Third-party issue',
  ]);
  const text = previewStatus(issues);
  for (const issue of issues) {
    assert.ok(text.includes(issue));
  }
  assert.match(text, /Preview only/);
  assert.match(text, /variant references/);
  assert.match(text, /collision outline/);
  assert.doesNotMatch(previewStatus(['Unknown issue']), /variant references|collision outline|Ready/);
  assert.match(previewStatus([]), /Ready/);
});

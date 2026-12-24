import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseProject, History, copyProject } from '../src/core.ts';
import { HISTORY_LIMIT } from '../src/history-storage.ts';

const sample = fs.readFileSync('tests/legacy436.json', 'utf8');
test('accept the original sprite but reject empty and malformed PNG data references', () => {
  const project = parseProject(sample);
  assert.equal(project.image, JSON.parse(sample).image);
  for (const image of ['data:image/png;base64,', 'data:image/png;base64,bad data!', 'plain.txt']) {
    assert.throws(() => parseProject(JSON.stringify({ ...project, image })), /PNG/);
  }
});

test('history trim and branching preserve revision identity and discard redo only after success', () => {
  const project = parseProject(sample);
  const history = new History(project);
  for (let revision = 1; revision <= HISTORY_LIMIT + 3; revision++) {
    project.hull.hullName = String(revision);
    history.push(project);
  }
  assert.equal(history.items.length, HISTORY_LIMIT);
  assert.equal(history.items[0].hull.hullName, '4');
  const tip = history.items.at(-1);
  const prior = history.undo()!;
  assert.throws(() => history.push({ ...project, invalid: BigInt(1) }));
  assert.equal(history.items.at(-1), tip);
  assert.equal(history.redo()?.hull.hullName, project.hull.hullName);
  history.undo();
  prior.hull.hullName = 'Branch';
  history.push(prior);
  assert.equal(history.redo(), null);
  assert.equal(history.undo()?.hull.hullName, String(HISTORY_LIMIT + 2));
});

test('copies isolate editable geometry and extensions while keeping image replacement local', () => {
  const project = parseProject(sample);
  project.hull.extra = { values: [7] };
  const draft = copyProject(project);
  assert.deepEqual(draft, project);
  draft.image = 'data:image/png;base64,AA==';
  draft.hull.weaponSlots[0].locations[0]++;
  (draft.hull.extra as { values: number[] }).values[0]++;
  assert.deepEqual(project.hull.extra, { values: [7] });
  assert.notEqual(draft.image, project.image);
  assert.notDeepEqual(draft.hull.weaponSlots[0].locations, project.hull.weaponSlots[0].locations);
});

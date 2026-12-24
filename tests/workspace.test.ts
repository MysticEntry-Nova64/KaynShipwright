import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DocumentSession } from '../src/document-session.ts';
const require = createRequire(import.meta.url),
  { createWorkspaceStore, runBatch } = require('../native/workspace-service.cjs');
async function fixture() {
  const hull = JSON.parse(await fs.readFile(new URL('../assets/verdant.ship', import.meta.url), 'utf8'));
  const image =
    'data:image/png;base64,' +
    (await fs.readFile(new URL('../assets/verdant.png', import.meta.url))).toString('base64');
  return { version: 1, image, hull };
}
test('load tickets cannot be accepted by a different document session', () => {
  const a = new DocumentSession(),
    b = new DocumentSession();
  a.load();
  b.load();
  assert.equal(b.accepts(a.beginLoad()), false);
});
test('workspace recovery keeps drafts and falls back to a previous valid snapshot', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'shipwright-recovery-'));
  try {
    const store = createWorkspaceStore(dir),
      p = await fixture(),
      d = {
        id: 'one',
        project: p,
        dirty: true,
        zoom: 1.25,
        selected: '',
        tool: 'bounds',
        autoAttempted: true,
      },
      value = { format: 1, active: 0, documents: [d] };
    await store.write(value);
    p.hull.hullName = 'Second';
    await store.write(value);
    assert.equal((await store.read()).workspace.documents[0].project.hull.hullName, 'Second');
    await fs.writeFile(path.join(dir, 'workspace-v1.json'), 'broken');
    const recovered = await store.read();
    assert.match(recovered.warning, /previous/);
    assert.notEqual(recovered.workspace.documents[0].project.hull.hullName, 'Second');
    await assert.rejects(async () => store.write({ ...value, active: 5 }), /Invalid/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
test('batch rejects duplicate IDs before publishing and reports per-file failures', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'shipwright-batch-'));
  try {
    const p = await fixture(),
      q = structuredClone(p);
    await assert.rejects(
      runBatch(
        dir,
        [
          { id: 'a', project: p },
          { id: 'b', project: q },
        ],
        'save',
      ),
      /Duplicate/,
    );
    assert.deepEqual(await fs.readdir(dir), []);
    q.hull.hullId = 'blocked';
    await fs.mkdir(path.join(dir, 'blocked.shipwright.json'));
    const result = await runBatch(
      dir,
      [
        { id: 'a', project: p },
        { id: 'b', project: q },
      ],
      'save',
    );
    assert.equal(result[0].ok, true);
    assert.equal(result[1].ok, false);
    assert.deepEqual(JSON.parse(await fs.readFile(result[0].output, 'utf8')), p);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('clear drains queued writes and removes latest plus previous recovery without touching saved files', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'shipwright-clear-'));
  try {
    const store = createWorkspaceStore(dir),
      project = await fixture(),
      value = {
        format: 1,
        active: 0,
        documents: [
          {
            id: 'one',
            project,
            dirty: true,
            zoom: 1,
            selected: '',
            tool: 'weapons',
            autoAttempted: true,
          },
        ],
      };
    await fs.writeFile(path.join(dir, 'saved.shipwright.json'), 'keep');
    const a = store.write(value),
      b = store.write(value),
      c = store.clear();
    await Promise.all([a, b, c]);
    assert.equal((await store.read()).workspace, null);
    assert.equal(await fs.readFile(path.join(dir, 'saved.shipwright.json'), 'utf8'), 'keep');
    assert.deepEqual((await fs.readdir(dir)).sort(), ['saved.shipwright.json']);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createLocationStore, installationRoot } = require('../native/location-service.cjs');

test('class reference art is optional and read only from the game installation', async () => {
  const { referenceSprites } = require('../native/ship-source.cjs');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'shipwright-class-references-'));
  try {
    assert.deepEqual(await referenceSprites(null), {});
    assert.deepEqual(await referenceSprites(root), {});
    const directory = path.join(root, 'starsector-core/graphics/ships/talon');
    await fs.mkdir(directory, { recursive: true });
    const file = path.join(directory, 'talon.png');
    const original = await fs.readFile(new URL('../assets/verdant.png', import.meta.url));
    await fs.writeFile(file, original);
    assert.deepEqual(await referenceSprites(root), {
      FIGHTER: 'data:image/png;base64,' + original.toString('base64'),
    });
    assert.deepEqual(await fs.readFile(file), original);
    await fs.writeFile(file, 'invalid image');
    assert.deepEqual(await referenceSprites(root), {});
  } finally {
    await fs.rm(root, { recursive: true });
  }
});
async function fixture() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'shipwright-location-'));
  const game = path.join(dir, 'Starsector');
  await fs.mkdir(path.join(game, 'starsector-core/data/hulls'), { recursive: true });
  return { dir, game, user: path.join(dir, 'user') };
}
test('default discovery is bounded, persisted and reused by the next launch', async () => {
  const x = await fixture();
  try {
    const store = createLocationStore(x.user, [path.join(x.dir, 'missing'), x.game]);
    const results = await Promise.all([store.get(), store.get(), store.get()]);
    assert.ok(results.every((r) => r.installation === x.game && r.detected && !r.needsSelection));
    assert.equal((await createLocationStore(x.user, []).get()).installation, x.game);
    assert.deepEqual(await fs.readdir(x.user), ['starsector-location.json']);
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});
test('missing defaults request selection; invalid selection preserves saved state', async () => {
  const x = await fixture();
  try {
    const store = createLocationStore(x.user, []);
    assert.equal((await store.get()).needsSelection, true);
    await assert.rejects(() => store.set(x.dir), /installation folder/);
    assert.equal((await store.get()).installation, null);
    await store.set(path.join(x.game, 'starsector-core'));
    const before = await fs.readFile(path.join(x.user, 'starsector-location.json'));
    await assert.rejects(() => store.set(path.join(x.dir, 'absent')), /installation folder/);
    assert.deepEqual(await fs.readFile(path.join(x.user, 'starsector-location.json')), before);
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});
test('browsing a mod cannot replace the remembered game installation', async () => {
  const x = await fixture();
  try {
    const store = createLocationStore(x.user, [x.game]);
    await store.get();
    const mod = path.join(x.dir, 'Mod');
    await fs.mkdir(path.join(mod, 'data/hulls'), { recursive: true });
    assert.equal(await store.rememberIfInstallation(mod), null);
    assert.equal((await store.get()).installation, x.game);
    assert.equal(await installationRoot('relative/path'), null);
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});
test('removed and malformed saved locations recover without trusting their contents', async () => {
  const x = await fixture();
  try {
    await fs.mkdir(x.user);
    await fs.writeFile(path.join(x.user, 'starsector-location.json'), '{bad');
    const first = await createLocationStore(x.user, []).get();
    assert.ok(first.warning);
    assert.ok(first.needsSelection);
    await fs.writeFile(
      path.join(x.user, 'starsector-location.json'),
      JSON.stringify({ version: 1, installation: path.join(x.dir, 'old') }),
    );
    const recovered = await createLocationStore(x.user, [x.game]).get();
    assert.equal(recovered.installation, x.game);
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});

test('unavailable discovery candidate cannot poison initialization or manual selection', async (t) => {
  const x = await fixture(),
    unavailable = path.join(x.dir, 'unavailable-drive');
  const original = fs.realpath;
  t.mock.method(fs, 'realpath', async (selected: any, ...args: any[]) => {
    if (selected === unavailable) {
      throw Object.assign(new Error('device not ready'), { code: 'UNKNOWN' });
    }
    return (original as any)(selected, ...args);
  });
  try {
    const detected = await createLocationStore(x.user, [unavailable, x.game]).get();
    assert.equal(detected.installation, x.game);
    assert.ok(detected.warning);
    const other = path.join(x.dir, 'other');
    await fs.mkdir(other);
    await fs.writeFile(
      path.join(other, 'starsector-location.json'),
      JSON.stringify({ version: 1, installation: unavailable }),
    );
    const store = createLocationStore(other, [unavailable]);
    const missing = await store.get();
    assert.equal(missing.needsSelection, true);
    assert.ok(missing.warning);
    assert.equal((await store.get()).installation, null);
    await store.set(x.game);
    assert.equal((await store.get()).installation, x.game);
    await assert.rejects(() => installationRoot(unavailable), { code: 'UNKNOWN' });
  } finally {
    t.mock.restoreAll();
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});

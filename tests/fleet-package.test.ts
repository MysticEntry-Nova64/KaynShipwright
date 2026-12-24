import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url),
  { buildDesignPack, exportFleetPackage } = require('../package-service.cjs');
const hash = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
async function ships() {
  const hull = JSON.parse(await fs.readFile(new URL('../assets/verdant.ship', import.meta.url), 'utf8')),
    image =
      'data:image/png;base64,' +
      (await fs.readFile(new URL('../assets/verdant.png', import.meta.url))).toString('base64');
  return ['alpha', 'beta'].map((id) => ({
    id,
    project: {
      version: 1,
      image,
      hull: {
        ...structuredClone(hull),
        hullId: id,
        hullName: id,
        spriteName: 'graphics/ships/' + id + '.png',
      },
    },
    preview: image,
  }));
}
const meta = { name: 'Combined fleet', version: '2.0' };
async function temp(run: (dir: string) => Promise<void>) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'shipwright-pack-'));
  try {
    await run(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

test('one manifest inventories all ships and deduplicates identical sprites without mutating source', async () => {
  const items = await ships(),
    before = JSON.stringify(items),
    built = buildDesignPack(items, meta),
    m = built.manifest;
  assert.equal(JSON.stringify(items), before);
  assert.equal(m.ships.length, 2);
  assert.equal(m.files.filter((f: any) => f.role === 'sprite').length, 1);
  assert.equal(m.ships[0].sprite, m.ships[1].sprite);
  for (const s of m.ships) {
    const hull = JSON.parse(built.files.get(s.hull).bytes),
      p = JSON.parse(built.files.get(s.project).bytes);
    assert.equal(hull.spriteName, s.sprite);
    assert.equal(p.hull.spriteName, s.sprite);
    assert.equal(p.image, items[0].project.image);
  }
  assert.equal(m.readiness, 'design-pack');
  assert.equal(m.gameVerified, false);
  assert.equal(m.verification.gameTestedExportHash, null);
  assert.equal([...built.files.keys()].filter((p) => p.endsWith('manifest.json')).length, 1);
});

test('preflight rejects duplicate IDs, missing sprites, path conflicts and reserved folder names', async () => {
  const items = await ships();
  const dup = structuredClone(items);
  dup[1].project.hull.hullId = 'ALPHA';
  assert.throws(() => buildDesignPack(dup, meta), /Duplicate/);
  const missing = structuredClone(items);
  missing[0].project.image = '';
  assert.throws(() => buildDesignPack(missing, meta));
  const conflict = structuredClone(items),
    bytes = Buffer.from(conflict[1].project.image.split(',')[1], 'base64');
  bytes[bytes.length - 1] ^= 1;
  conflict[1].project.image = 'data:image/png;base64,' + bytes.toString('base64');
  conflict[1].project.hull.spriteName = conflict[0].project.hull.spriteName;
  assert.throws(() => buildDesignPack(conflict, meta), /same path/);
  const prefix = structuredClone(items);
  prefix[0].project.hull.spriteName = 'graphics/a.png';
  prefix[1].project.hull.spriteName = 'graphics/a.png/b.png';
  prefix[1].project.image = conflict[1].project.image;
  assert.throws(() => buildDesignPack(prefix, meta), /directory path conflict/);
  assert.throws(() => buildDesignPack(items, { name: 'con', version: '1' }), /Unsafe/);
});

test('re-export updates the same folder and removes obsolete owned ship files, without version copies', async () =>
  temp(async (dir) => {
    const items = await ships(),
      folder = await exportFleetPackage(dir, items, meta),
      manifest = JSON.parse(await fs.readFile(path.join(folder, 'manifest.json'), 'utf8'));
    for (const file of manifest.files) {
      const bytes = await fs.readFile(path.join(folder, file.path));
      assert.equal(hash(bytes), file.sha256);
      assert.equal(bytes.length, file.bytes);
    }
    items[0].project.hull.hullName = 'Changed';
    const second = await exportFleetPackage(dir, [items[0]], { ...meta, version: '3.0' });
    assert.equal(second, folder);
    assert.deepEqual(await fs.readdir(dir), ['Combined-fleet']);
    const updated = JSON.parse(await fs.readFile(path.join(folder, 'manifest.json'), 'utf8'));
    assert.equal(updated.package.version, '3.0');
    assert.equal(updated.ships.length, 1);
    assert.notEqual(updated.exportHash, manifest.exportHash);
    await assert.rejects(fs.access(path.join(folder, 'projects/beta.shipwright.json')));
  }));

test('write and publication failures preserve the previous complete export', async () =>
  temp(async (dir) => {
    const items = await ships(),
      folder = await exportFleetPackage(dir, items, meta),
      before = await fs.readFile(path.join(folder, 'manifest.json'));
    const write = fs.writeFile;
    let count = 0;
    fs.writeFile = (async (...args: any[]) => {
      if (++count === 3) {
        throw Error('Injected write failure');
      }
      return (write as any)(...args);
    }) as any;
    try {
      await assert.rejects(exportFleetPackage(dir, items, meta), /Injected write/);
    } finally {
      fs.writeFile = write;
    }
    assert.deepEqual(await fs.readFile(path.join(folder, 'manifest.json')), before);
    const rename = fs.rename;
    fs.rename = (async (from: any, to: any) => {
      if (String(from).includes('.shipwright-pack-stage-')) {
        throw Error('Injected publish failure');
      }
      return rename(from, to);
    }) as any;
    try {
      await assert.rejects(exportFleetPackage(dir, items, meta), /Injected publish/);
    } finally {
      fs.rename = rename;
    }
    assert.deepEqual(await fs.readFile(path.join(folder, 'manifest.json')), before);
    assert.deepEqual(await fs.readdir(dir), ['Combined-fleet']);
  }));

test('unrelated files and linked destinations are preserved and rejected', async () =>
  temp(async (dir) => {
    const items = await ships(),
      folder = await exportFleetPackage(dir, items, meta);
    await fs.writeFile(path.join(folder, 'personal.txt'), 'keep');
    await assert.rejects(exportFleetPackage(dir, items, meta), /unrelated file/);
    assert.equal(await fs.readFile(path.join(folder, 'personal.txt'), 'utf8'), 'keep');
    await fs.mkdir(path.join(dir, 'unknown'));
    await fs.writeFile(path.join(dir, 'unknown', 'keep.txt'), 'keep');
    await assert.rejects(exportFleetPackage(dir, items, { name: 'unknown', version: '1' }));
    assert.equal(await fs.readFile(path.join(dir, 'unknown', 'keep.txt'), 'utf8'), 'keep');
  }));

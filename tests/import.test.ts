import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
const require = createRequire(import.meta.url);
const { parseShip, scan, prepare, createLibrary } = require('../import-service.cjs');
const base = JSON.parse(await fs.readFile(new URL('../assets/verdant.ship', import.meta.url), 'utf8'));
const png = await fs.readFile(new URL('../assets/verdant.png', import.meta.url));
async function fixture() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'shipwright-import-test-'));
  const root = path.join(dir, 'Test Mod'),
    file = path.join(root, 'data/hulls/test.ship'),
    sprite = path.join(root, 'graphics/custom sprite/test.png');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.mkdir(path.dirname(sprite), { recursive: true });
  const hull = {
    ...structuredClone(base),
    spriteName: 'graphics/custom sprite/test.png',
    custom: { retained: [1, 'x'] },
  };
  await fs.writeFile(file, JSON.stringify(hull));
  await fs.writeFile(sprite, png);
  return { dir, root, file, sprite, hull };
}
const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
test('comment parser preserves string contents and rejects executable/malformed data', () => {
  assert.deepEqual(parseShip('\uFEFF{#line\n"url":"https://x/#,]", /*block*/ "n":[1,2,],}'), {
    url: 'https://x/#,]',
    n: [1, 2],
  });
  assert.throws(() => parseShip('{"x":function(){}}'));
  assert.throws(() => parseShip('{/* unfinished'));
});
test('ship and matched sprite become independent persistent library copies', async () => {
  const x = await fixture();
  try {
    const before = sha(await fs.readFile(x.file)) + sha(await fs.readFile(x.sprite)),
      prepared = await prepare(x.file),
      lib = createLibrary(path.join(x.dir, 'library'));
    const first = await lib.add(prepared);
    assert.equal(first.duplicate, false);
    const loaded = await createLibrary(path.join(x.dir, 'library')).get(first.entry.id);
    assert.deepEqual(loaded.project.hull, x.hull);
    assert.equal(loaded.project.image, 'data:image/png;base64,' + png.toString('base64'));
    loaded.project.hull.hullName = 'Edited';
    assert.notEqual((await lib.get(first.entry.id)).project.hull.hullName, 'Edited');
    assert.equal((await lib.add(prepared)).duplicate, true);
    assert.equal((await lib.list()).entries.length, 1);
    assert.equal(sha(await fs.readFile(x.file)) + sha(await fs.readFile(x.sprite)), before);
    const other = path.join(x.dir, 'Other Mod');
    await fs.cp(x.root, other, { recursive: true });
    await lib.add(await prepare(path.join(other, 'data/hulls/test.ship')));
    assert.equal((await lib.list()).entries.length, 2);
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});
test('concurrent identical imports deduplicate without overwriting library entries', async () => {
  const x = await fixture();
  try {
    const lib = createLibrary(path.join(x.dir, 'library')),
      p = await prepare(x.file),
      r = await Promise.all(Array.from({ length: 6 }, () => lib.add(p)));
    assert.equal(r.filter((e) => !e.duplicate).length, 1);
    assert.equal(new Set(r.map((e) => e.entry.id)).size, 1);
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});
test('missing sprite can be manually supplied; invalid input never publishes', async () => {
  const x = await fixture();
  try {
    await fs.rename(x.sprite, x.sprite + '.manual');
    await assert.rejects(() => prepare(x.file), { code: 'SPRITE_REQUIRED' });
    const p = await prepare(x.file, [], x.sprite + '.manual');
    assert.equal(p.project.hull.hullId, base.hullId);
    await fs.writeFile(x.file, JSON.stringify({ ...x.hull, spriteName: 'graphics/../outside.png' }));
    await assert.rejects(() => prepare(x.file));
    await fs.writeFile(x.file, 'bad');
    await assert.rejects(() => prepare(x.file));
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});
test('folder browsing returns same IDs from separate mods without replacing either', async () => {
  const x = await fixture();
  try {
    const install = path.join(x.dir, 'Game');
    await fs.mkdir(path.join(install, 'mods'), { recursive: true });
    await fs.cp(x.root, path.join(install, 'starsector-core'), { recursive: true });
    await fs.cp(x.root, path.join(install, 'mods/Example'), { recursive: true });
    const result = await scan(install);
    assert.equal(result.length, 2);
    assert.equal(new Set(result.map((e) => e.id)).size, 2);
    assert.deepEqual(new Set(result.map((e) => e.source)), new Set(['Starsector', 'Example']));
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});
test('library write failure cleans only owned staging and preserves earlier entry', async () => {
  const x = await fixture();
  try {
    const dir = path.join(x.dir, 'library'),
      lib = createLibrary(dir),
      p = await prepare(x.file);
    await lib.add(p);
    const before = await fs.readdir(dir),
      write = fs.writeFile;
    let injected = false;
    (fs as any).writeFile = async (file: any, ...args: any[]) => {
      if (String(file).includes('.pending-')) {
        injected = true;
        throw Error('Injected library write failure');
      }
      return (write as any)(file, ...args);
    };
    try {
      await assert.rejects(
        () => lib.add({ ...p, fingerprint: 'new' }),
        /Injected library write failure/,
      );
    } finally {
      (fs as any).writeFile = write;
    }
    assert.ok(injected);
    assert.deepEqual(await fs.readdir(dir), before);
    assert.equal((await lib.list()).entries.length, 1);
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});
test('SYSTEM slots and safe mod sprite paths preserve source semantics', async () => {
  const x = await fixture();
  try {
    x.hull.weaponSlots[0].type = 'SYSTEM';
    await fs.writeFile(x.file, JSON.stringify(x.hull));
    assert.equal((await prepare(x.file)).project.hull.weaponSlots[0].type, 'SYSTEM');
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});
test('malformed scan metadata is reported per ship without losing valid ships', async () => {
  const x = await fixture();
  try {
    await fs.writeFile(path.join(path.dirname(x.file), 'bad.ship'), '{"hullName":{},"hullId":42}');
    const entries = await scan(x.root);
    assert.equal(entries.length, 2);
    assert.equal(entries.filter((e) => e.error).length, 1);
    assert.ok(entries.some((e) => e.hullId === base.hullId && !e.error));
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});
test('corrupt saved entry reports a warning while good entries remain usable', async () => {
  const x = await fixture();
  try {
    const dir = path.join(x.dir, 'library'),
      lib = createLibrary(dir),
      good = await lib.add(await prepare(x.file));
    const bad = path.join(dir, 'ship-00000000-0000-0000-0000-000000000000');
    await fs.mkdir(bad);
    await fs.writeFile(path.join(bad, 'entry.json'), 'corrupt');
    const result = await lib.list();
    assert.equal(result.entries.length, 1);
    assert.equal(result.warnings.length, 1);
    assert.equal((await lib.get(good.entry.id)).project.hull.hullId, base.hullId);
  } finally {
    await fs.rm(x.dir, { recursive: true, force: true });
  }
});

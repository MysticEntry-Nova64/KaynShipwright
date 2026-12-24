import { test } from 'node:test';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { readCatalog } = require('../native/game-catalog.cjs');
test('Browse reads valid siblings while reporting invalid files and absent references', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sw424-'));
  t.after(() => fs.rm(root, { recursive: true }));
  const dir = path.join(root, 'starsector-core', 'data'),
    h = path.join(dir, 'hulls'),
    v = path.join(dir, 'variants');
  await fs.mkdir(h, { recursive: true });
  await fs.mkdir(v);
  const put = (f: string, s: string) => fs.writeFile(path.join(h, f), s);
  await put('demo.ship', '{"hullName":"Sample","hullId":"sample","builtInWings":["test_wing"]}');
  await put(
    'extra.skin',
    '{"skinHullId":"extra","baseHullId":"sample","mult":.5,"addHints":[CIVILIAN],"text":"Keep :.8"}',
  );
  await put('invalid.ship', '{');
  await put('ship_data.csv', 'name,id,designation\nSample,sample,"Class, custom"\n');
  await put('wing_data.csv', 'id,variant,num\ntest_wing,absent,2\n');
  await fs.writeFile(
    path.join(v, 'demo.variant'),
    '{"variantId":"variant","hullId":"extra","wings":["test_wing","test_wing"]}',
  );
  const a = await readCatalog(root);
  assert.equal(a.summary.length, 4);
  assert.equal(a.notes.length, 1);
  const item = (key: string) => a.summary.find((x: any) => x.key === key);
  assert.equal(item('hull/sample').fields.Designation, 'Class, custom');
  assert.match(item('wing/test_wing').issues[0], /absent/);
  assert.equal(item('variant/variant').links.find((x: any) => x.key === 'wing/test_wing').count, 2);
  assert.equal(JSON.parse((await a.detail('skin/extra')).raw).text, 'Keep :.8');
  await assert.rejects(a.detail('not-in-index'));
  await assert.rejects(readCatalog(null));
});

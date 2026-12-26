import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { saveFile } = require('../save-service.cjs');
const { inspect } = require('../native/destinations.cjs');
test('replacement refuses a staged document changed after initial readback', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ship508-'));
  const target = path.join(dir, 'design.shipwright.json');
  const rename = fs.rename;
  try {
    await fs.writeFile(target, 'previous');
    const stamp = await inspect(target);
    fs.rename = async (from, to) => {
      await rename(from, to);
      if (from === target) {
        const folder = (await fs.readdir(dir)).find((name) => name.startsWith('.shipwright-save-'))!;
        await fs.writeFile(path.join(dir, folder, 'document'), 'wrong');
      }
    };
    await assert.rejects(saveFile(target, 'revised', stamp), /staged document/i);
    assert.equal(await fs.readFile(target, 'utf8'), 'previous');
    assert.deepEqual(await fs.readdir(dir), ['design.shipwright.json']);
  } finally {
    fs.rename = rename;
    await fs.rm(dir, { recursive: true });
  }
});

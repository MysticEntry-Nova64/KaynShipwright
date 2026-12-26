import { test } from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { publish } = require('../assembly-export.cjs');
test('interrupted standalone registration leaves no visible manifest', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'standalone508-'));
  const write = fs.writeFile;
  let injected = false;
  try {
    fs.writeFile = async (file, data, options) => {
      if (typeof data === 'string' || Buffer.isBuffer(data)) {
        const text = data.toString();
        if (text.includes('"gameVersion"') && text.includes('"Shipwright"')) {
          injected = true;
          await write(file, text.slice(0, 12), options);
          throw Error('interrupted registration');
        }
      }
      await write(file, data, options);
    };
    await assert.rejects(publish(dir, require('../assembly-example.json')), /interrupted registration/);
    assert.equal(injected, true);
    const files = await fs.readdir(dir, { recursive: true });
    assert.equal(
      files.some((f) => path.basename(f) === 'mod_info.json'),
      false,
    );
  } finally {
    fs.writeFile = write;
    await fs.rm(dir, { recursive: true });
  }
});

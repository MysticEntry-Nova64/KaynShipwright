const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

// Moving the original changes ctime. Compare its file ID, mtime and digest.
function movedIdentity(stamp) {
  if (!stamp) {
    return null;
  }
  const [device, inode, , modified, digest] = stamp.split('/');
  return [device, inode, modified, digest].join('/');
}
async function publish(temporary, file, expected, inspect, bytes) {
  if (expected === null) {
    await fs.link(temporary, file);
    return;
  }
  if ((await inspect(file)) !== expected) {
    throw Error('File changed during review. Check it again before replacing.');
  }
  const folder = path.dirname(file);
  const holding = await fs.mkdtemp(path.join(folder, 'Shipwright recovery '));
  const previous = path.join(holding, path.basename(file));
  const recovery = require('./picker-recovery.cjs');
  const removeRecord = () => fs.unlink(path.join(holding, recovery.marker)).catch(() => {});
  let moved = false;
  try {
    // Probe link support before touching the destination.
    const probe = path.join(holding, '.check');
    await fs.link(temporary, probe);
    await fs.unlink(probe);
    await recovery.record(holding, file, expected);
    await fs.rename(file, previous);
    moved = true;
    if (movedIdentity(await inspect(previous)) !== movedIdentity(expected)) {
      throw Error('Another writer changed this file. Review it again.');
    }
    // After publication both paths reference one file. Compare against the original buffer.
    const staged = await fs.readFile(temporary);
    if (bytes && !staged.equals(bytes)) {
      throw Error('Staged document changed. Save again.');
    }
    const payload = bytes ?? staged;
    await fs.link(temporary, file);
    const now = await fs.readFile(file);
    if (
      !now.equals(payload) ||
      movedIdentity(await inspect(previous)) !== movedIdentity(expected)
    ) {
      throw Error('A concurrent change was detected.');
    }
  } catch (error) {
    if (moved) {
      try {
        await fs.link(previous, file);
        await fs.unlink(previous);
      } catch {
        throw Error(
          error.message +
            ' The previous file is in ' +
            previous +
            '. Review both files before retrying.',
        );
      }
    }
    await removeRecord();
    await fs.rmdir(holding).catch(() => {
      /* Never remove other content. */
    });
    throw error;
  }
  try {
    await fs.unlink(previous);
    await removeRecord();
    await fs.rmdir(holding);
  } catch (error) {
    console.warn('Previous version retained in ' + holding, error);
  }
}
function owners() {
  const known = new Map();
  return {
    clear: () => known.clear(),
    matches(document, name, file, stamp) {
      const saved = known.get(document);
      return !!stamp && saved?.name === name && saved.file === file && saved.stamp === stamp;
    },
    async record(document, name, file, text, inspect) {
      if (!Number.isSafeInteger(document)) {
        return;
      }
      known.delete(document);
      const stamp = await inspect(file);
      if (!stamp || !stamp.endsWith('/' + crypto.createHash('sha256').update(text).digest('hex'))) {
        return;
      }
      if (known.size >= 32) {
        known.delete(known.keys().next().value);
      }
      known.set(document, { name, file, stamp });
    },
  };
}
module.exports = { publish, owners };

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { boundedRead } = require('./file-io.cjs');
const marker = '.shipwright-recovery.json';
const record = async (dir, file, stamp) => {
  if (!file.toLowerCase().endsWith('.shipwright.json')) {
    return;
  }
  await fs.writeFile(
    path.join(dir, marker),
    JSON.stringify({ version: 1, name: path.basename(file), digest: stamp.split('/').at(-1) }),
    { flag: 'wx' },
  );
};
async function identify(parent, folder) {
  if (!/^Shipwright recovery [a-zA-Z0-9]{6}$/.test(folder)) {
    return;
  }
  const dir = path.join(parent, folder);
  if (!(await fs.lstat(dir)).isDirectory()) {
    return;
  }
  const file = path.join(dir, marker);
  if (!(await fs.lstat(file)).isFile()) {
    return;
  }
  const info = JSON.parse((await boundedRead(file, 4096)).toString());
  if (
    !info ||
    typeof info.name !== 'string' ||
    typeof info.digest !== 'string' ||
    info.version !== 1 ||
    !/^.+\.shipwright\.json$/i.test(info.name) ||
    /[\\/:*?"<>|\0]/.test(info.name) ||
    !/^[a-f0-9]{64}$/.test(info.digest)
  ) {
    return;
  }
  return { ...info, file: path.join(dir, info.name) };
}
async function candidate(parent, folder) {
  if (!/^Shipwright recovery [a-zA-Z0-9]{6}$/.test(folder)) {
    return false;
  }
  const dir = path.join(parent, folder);
  return (await fs.lstat(dir)).isDirectory() && (await fs.lstat(path.join(dir, marker))).isFile();
}
function summary(project, stat) {
  return [
    project.hull.hullName,
    stat.mtime.toLocaleString(),
    String(project.hull.weaponSlots?.length ?? 0),
    String(project.hull.engineSlots?.length ?? 0),
  ];
}
async function inspect(parent, folder, expected) {
  const info = await identify(parent, folder).catch(() => null);
  if (!info) {
    throw Error('Incomplete recovery record. Keep the folder and check your saved projects.');
  }
  if (expected && expected !== info.digest + '/' + info.name) {
    throw Error('Recovery record changed. Inspect it again.');
  }
  const stat = await fs.lstat(info.file).catch(() => {
    throw Error('Previous design is missing or inaccessible. Check the original location.');
  });
  if (!stat.isFile()) {
    throw Error('Recovery data unavailable.');
  }
  const bytes = await boundedRead(info.file, 40000000);
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== info.digest) {
    throw Error('Recovery data changed. Both locations are preserved.');
  }
  const project = require('../core-node.cjs').parseProject(bytes.toString('utf8'));
  if (expected) {
    const stem = info.name.slice(0, -'.shipwright.json'.length);
    for (let i = 1; i <= 100; i++) {
      const name = stem + ' (recovered ' + i + ').shipwright.json';
      try {
        await require('../save-service.cjs').saveFile(path.join(parent, name), bytes, null);
        return { name };
      } catch (error) {
        const reason = {
          ENOSPC: 'Free disk space',
          EROFS: 'Use a writable drive',
          EACCES: 'Check folder permissions',
          EBUSY: 'Close other programs using this file',
          EPERM: 'Check permissions and hard link support',
          ENOTSUP: 'Use a drive that supports hard links',
          EOPNOTSUPP: 'Use a drive that supports hard links',
          EXDEV: 'Use one filesystem',
        }[error.code];
        if (reason) {
          throw Error(reason + '. Recovery data retained. Retry after correcting the problem.');
        }
        if (error.code !== 'EEXIST') {
          throw error;
        }
      }
    }
    throw Error('Choose a different destination. All recovery names are occupied.');
  }
  const current = await fs.lstat(path.join(parent, info.name)).catch((e) => {
    if (e.code !== 'ENOENT') {
      throw e;
    }
  });
  let comparison = null;
  if (current?.isFile()) {
    try {
      const latest = await boundedRead(path.join(parent, info.name), 40000000);
      comparison = summary(
        require('../core-node.cjs').parseProject(latest.toString('utf8')),
        current,
      );
    } catch {
      /* The current file need not be readable to recover the earlier version. */
    }
  }
  return {
    previous: summary(project, stat),
    comparison,
    key: info.digest + '/' + info.name,
    title: project.hull.hullName,
    name: info.name,
    modified: stat.mtime.toLocaleString(),
    current: current
      ? comparison
        ? 'The current file stays unchanged.'
        : 'Current file cannot be compared. It stays unchanged.'
      : 'The original location is empty.',
    image: (
      await require('./picker-preview.cjs')
        .preview(info.file)
        .catch(() => null)
    )?.image,
  };
}
module.exports = { record, candidate, identify, inspect, marker };

const fs = require('node:fs/promises'),
  path = require('node:path');
exports.info = async (folder, names, leaf) => {
  if (!Array.isArray(names) || names.length > 80) {
    throw Error('Request up to one page of details.');
  }
  const rows = [];
  for (let i = 0; i < names.length; i += 8) {
    rows.push(
      ...(await Promise.all(
        names.slice(i, i + 8).map(async (name) => {
          const stat = await fs.lstat(path.join(folder, leaf(name))).catch(() => null);
          return stat?.isFile() ? [stat.size, stat.mtimeMs] : null;
        }),
      )),
    );
  }
  return rows;
};

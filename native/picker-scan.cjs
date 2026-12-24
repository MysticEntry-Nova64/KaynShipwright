const fs = require('node:fs/promises');
const path = require('node:path');
exports.scan = async (folder, state, alive) => {
  const suffix = state.mode === 'save' ? path.extname(state.options.defaultPath).toLowerCase() : '';
  const rows = [];
  const directory = await fs.opendir(folder, { bufferSize: 256 });
  for await (const entry of directory) {
    if (!alive()) {
      return null;
    }
    if (entry.name.startsWith('.')) {
      continue;
    }
    if (
      entry.isDirectory() ||
      (entry.isFile() &&
        state.mode !== 'folder' &&
        (suffix ? entry.name.toLowerCase().endsWith(suffix) : state.ext(entry.name)))
    ) {
      rows.push([entry.name, entry.isDirectory()]);
    }
  }
  const order = new Intl.Collator(undefined, { numeric: true });
  return rows.sort((a, b) => Number(b[1]) - Number(a[1]) || order.compare(a[0], b[0]));
};

// One detail snapshot per dialog. Callers supply newly read, privately owned bytes.
// Never reuse parsed projects for opening, saving or export.
exports.detailSlot = function detailSlot() {
  let latest = null;
  function clear() {
    latest = null;
  }
  function read(file, bytes, describe) {
    if (latest?.file === file && latest.bytes.equals(bytes)) {
      return latest.preview;
    }
    clear();
    const preview = describe();
    if (bytes.length <= 512 * 1024 && !preview.assembly) {
      latest = { file, bytes, preview: Object.freeze(preview) };
    }
    return preview;
  }
  return { read, clear };
};

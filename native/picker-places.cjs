const fs = require('node:fs/promises');
const path = require('node:path');
const { saveFile } = require('../save-service.cjs');
function places(profile) {
  const file = path.join(profile, 'explorer-places.json');
  let state;
  let writes = Promise.resolve();
  const clean = (items) =>
    Array.isArray(items)
      ? items.filter((value) => typeof value === 'string' && path.isAbsolute(value)).slice(0, 12)
      : [];
  const load = () =>
    (state ||= fs
      .readFile(file, 'utf8')
      .then(JSON.parse)
      .catch(() => ({}))
      .then((value) => ({
        favorites: clean(value?.favorites),
        files: clean(value?.files),
        folders: clean(value?.folders),
      })));
  const update = async (fn) => {
    const data = await load();
    fn(data);
    const payload = JSON.stringify(data);
    writes = writes.catch(() => false).then(() => saveFile(file, payload));
    await writes;
    return data;
  };
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const without = (items, file) => items.filter((value) => !same(value, file));
  const remember = (items, file) => [file, ...without(items, file)].slice(0, 8);
  return {
    load,
    toggle: (folder) =>
      update((data) => {
        const rest = without(data.favorites, folder);
        if (rest.length === data.favorites.length && rest.length >= 12) {
          throw Error('Remove a favorite before adding another.');
        }
        data.favorites = rest.length === data.favorites.length ? [folder, ...rest] : rest;
      }),
    forget: (folder) =>
      update((data) => {
        data.favorites = without(data.favorites, folder);
      }),
    clear: () =>
      update((data) => {
        data.files = [];
        data.folders = [];
      }),
    visit: (folder, project) =>
      update((data) => {
        data.folders = remember(data.folders, folder);
        if (project) {
          data.files = remember(data.files, project);
        }
      }),
  };
}
module.exports = { places };

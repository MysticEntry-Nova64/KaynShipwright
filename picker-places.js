window.pickerPlaces = (panel, call, navigate) => {
  const q = (selector) => panel.querySelector(selector);
  const star = q('#favorite');
  const side = q('.locations');
  const section = document.createElement('div');
  section.id = 'bookmarks';
  side.prepend(section);
  let folder;
  const item = (text, action, title) => {
    const button = document.createElement('button');
    button.textContent = text;
    button.title = title;
    button.onclick = action;
    return button;
  };
  const change = async (op, value) => {
    const data = await call(op, value);
    if (!panel.open) {
      return;
    }
    if (data?.error) {
      q('#notice').textContent = data.error;
      return;
    }
    show(data, folder);
  };
  function show(data, current) {
    folder = current;
    section.replaceChildren();
    const marked = data.favorites.some((path) => path.toLowerCase() === current.toLowerCase());
    star.disabled = false;
    star.ariaPressed = String(marked);
    star.textContent = marked ? '★' : '☆';
    star.title = star.ariaLabel = marked ? 'Remove favorite' : 'Add favorite';
    star.onclick = () => change('favorite');
    function list(title, paths, project = false) {
      if (!paths.length) {
        return;
      }
      const group = document.createElement('details');
      group.open = title === 'Favorites';
      const label = document.createElement('summary');
      label.textContent = title;
      group.append(label);
      for (const path of paths) {
        const row = document.createElement('div');
        const name = path.split(/[\\/]/).pop() || path;
        row.append(item(name, () => navigate(project ? 'recentFile' : 'address', path), path));
        if (title === 'Favorites') {
          const remove = item('×', () => change('forget', path), 'Remove ' + name);
          remove.ariaLabel = remove.title;
          row.append(remove);
        }
        group.append(row);
      }
      if (project) {
        group.id = 'recentFiles';
      }
      section.append(group);
    }
    list('Favorites', data.favorites);
    if (q('#explorerTitle').textContent === 'Open project') {
      list('Recent projects', data.files, true);
    }
    list('Recent folders', data.folders);
    if (data.files.length || data.folders.length) {
      const clear = item(
        'Clear recent',
        () => change('clearRecent'),
        'Clear recent projects and folders',
      );
      clear.id = 'clearRecent';
      section.append(clear);
    }
  }
  return show;
};

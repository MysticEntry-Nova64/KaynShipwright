export interface FileChoice {
  id: string;
  name: string;
  detail: string;
  dirty: boolean;
  current: boolean;
  image: string;
}
export function projectPicker(container: HTMLElement, changed: () => unknown) {
  const ids = new Set<string>();
  function reset(projects: FileChoice[]) {
    ids.clear();
    container.replaceChildren();
    for (const [index, project] of projects.entries()) {
      const row = document.createElement('label'),
        box = document.createElement('input'),
        caption = document.createElement('span'),
        image = document.createElement('img');
      box.type = 'checkbox';
      box.value = project.id;
      box.checked = project.current;
      if (project.current) {
        ids.add(project.id);
      }
      box.onchange = () => {
        if (box.checked) {
          ids.add(project.id);
        } else {
          ids.delete(project.id);
        }
        changed();
      };
      caption.textContent =
        index +
        1 +
        ' · ' +
        project.name +
        (project.dirty ? ' • Unsaved' : '') +
        (project.current ? ' · Current' : '');
      const detail = document.createElement('small');
      detail.textContent = project.detail;
      caption.append(detail);
      image.alt = '';
      image.loading = 'lazy';
      if (project.image.startsWith('data:image/png')) {
        image.src = project.image;
      }
      row.append(box, image, caption);
      container.append(row);
    }
  }
  return {
    reset,
    has: (id: string) => ids.has(id),
    all: (include: boolean) => {
      ids.clear();
      for (const box of container.querySelectorAll('input')) {
        box.checked = include;
        if (include) {
          ids.add(box.value);
        }
      }
      changed();
    },
  };
}

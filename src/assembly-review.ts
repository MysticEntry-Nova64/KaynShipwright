import { describe, review } from './assembly-sync';
export function reviewSnapshot(
  rows: ReturnType<typeof review>,
  exporting: boolean,
  choose: (choice: number | 'keep') => void,
) {
  const d = document.createElement('dialog');
  d.id = 'snapshotReview';
  d.setAttribute('aria-labelledby', 'snapTitle');
  d.innerHTML = `<small>SHIP ASSEMBLY</small><h2 id="snapTitle">Review assembly differences</h2>
 <p>The assembly keeps a separate copy. Updating a hull preserves the assembly name, attached sections and their positions. You can undo the update.</p>
 <section></section><footer><button id="snapCancel">Cancel</button></footer>`;
  const cancel = d.querySelector<HTMLButtonElement>('#snapCancel')!;
  const add = (root: HTMLElement, tag: string, text: string) => {
    const a = document.createElement(tag);
    a.textContent = text;
    root.append(a);
    return a;
  };
  function finish(choice: number | 'keep') {
    d.close();
    choose(choice);
  }
  for (const row of rows) {
    const box = add(d.querySelector('section')!, 'div', '');
    add(
      box,
      'small',
      (row.index ? 'Section ' + row.index : 'Base hull') + ' · ' + row.changes.join(', '),
    );
    add(box, 'strong', 'Assembly copy');
    add(box, 'p', describe(row.saved));
    add(box, 'strong', 'Editor');
    add(box, 'p', describe(row.source));
    if (row.ambiguous) {
      add(box, 'p', 'Multiple tabs share this ID. Resolve the duplicate tabs before updating.');
    } else if (row.index && row.source.statistics) {
      add(
        box,
        'p',
        'Custom statistics apply to standalone hulls. Keep the saved section or choose a separate section project.',
      );
    } else if (row.index && (row.source.systemId || row.source.specialDefense)) {
      add(
        box,
        'p',
        'Sections cannot use independent systems. Keep the saved copy or remove these settings first.',
      );
    } else {
      add(box, 'button', row.index ? 'Update section' : 'Update base hull').onclick = () =>
        finish(row.index);
    }
  }
  if (exporting) {
    add(d.querySelector('footer')!, 'button', 'Export assembly copy').onclick = () => finish('keep');
  }
  cancel.onclick = () => d.close();
  d.onclose = () => d.remove();
  document.body.append(d);
  d.showModal();
  cancel.focus();
}

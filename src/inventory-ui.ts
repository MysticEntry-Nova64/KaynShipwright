import { eligibility } from './eligibility';
export async function inspectInventory(parent: HTMLDialogElement, available: ReadonlySet<string>) {
  const view = document.createElement('dialog');
  view.className = 'labReview';
  view.setAttribute('aria-label', 'Equipment inventory');
  view.innerHTML =
    '<small>SHIPDATA / EQUIPMENT</small><h2>Equipment inventory</h2><input aria-label="Search equipment" placeholder="Search name, ID, category or status"><p role="status">Reading tables…</p><section tabindex="0"></section><button>Close</button>';
  document.body.append(view);
  view.querySelector('button')!.onclick = () => view.close();
  view.onclose = () => view.remove();
  view.showModal();
  const status = view.querySelector('p')!,
    list = view.querySelector('section')!,
    search = view.querySelector('input')!;
  search.focus();
  const data = await window.desktop?.inventory?.().catch(() => null);
  if (!view.open || !parent.open) {
    return;
  }
  if (!data) {
    status.textContent = 'Choose a Starsector installation to inspect equipment.';
    return;
  }
  const lines = data.rows.map((row) =>
    [row.kind, row.name, row.id, row.source || 'Core', eligibility(row, available)].join(' · '),
  );
  function draw() {
    const matches = lines.filter((line) =>
      line.toLowerCase().includes(search.value.trim().toLowerCase()),
    );
    status.textContent =
      matches.length +
      ' matches · First 150 shown. Catalog matches still require fitting checks. ' +
      data!.notes.slice(0, 3).join(' ');
    list.replaceChildren(
      ...matches.slice(0, 150).map((line) => {
        const cell = document.createElement('div');
        cell.textContent = line;
        return cell;
      }),
    );
  }
  search.oninput = draw;
  draw();
}

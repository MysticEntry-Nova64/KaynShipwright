// Group long lists so Chromium can skip layout far outside the scrollport.
// All controls stay in the document and retain native focus and search.
const batchSize = 24;
const threshold = 96;

// The caller may guarantee an attached prefix. Keep complete batches only.
// Rebuild the partial tail so containment size follows the actual row count.
export function replaceList(root: HTMLElement, rows: HTMLElement[], attachedPrefix = 0) {
  if (rows.length < threshold) {
    root.replaceChildren(...rows);
    return;
  }
  const retained = attachedPrefix >= threshold ? Math.floor(attachedPrefix / batchSize) : 0;
  const batch = document.createDocumentFragment();
  for (let i = retained * batchSize; i < rows.length; i += batchSize) {
    const block = document.createElement('div');
    block.className = 'rowBatch';
    block.style.containIntrinsicBlockSize =
      'auto ' + Math.min(rows.length - i, batchSize) * (root.id === 'mountList' ? 33 : 62) + 'px';
    block.append(...rows.slice(i, i + batchSize));
    batch.append(block);
  }
  if (!retained) {
    root.replaceChildren(batch);
    return;
  }
  while (root.childElementCount > retained) {
    root.lastElementChild!.remove();
  }
  root.append(batch);
}

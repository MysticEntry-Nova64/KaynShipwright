// Keep one selectable JSON document. Newlines belong to the preceding block.
// Offscreen blocks reserve their line height without laying out every glyph.
export function renderPreview(pre: HTMLElement, text: string) {
  const blockLines = 128;
  if (text.length < 16384) {
    pre.textContent = text;
    return;
  }
  const fragment = document.createDocumentFragment();
  // Keep the longest line laid out so the horizontal scroll range is available
  // before scrolling down to a long extension field in a modded hull.
  let longest = 0;
  let widest: HTMLElement | undefined;
  let start = 0;
  while (start < text.length) {
    let end = start;
    let lines = 0;
    let columns = 0;
    while (lines < blockLines && end < text.length) {
      const newline = text.indexOf('\n', end);
      columns = Math.max(columns, (newline < 0 ? text.length : newline) - end);
      end = newline < 0 ? text.length : newline + 1;
      lines++;
    }
    const block = document.createElement('span');
    block.style.containIntrinsicBlockSize = 'auto ' + lines + 'lh';
    if (columns > longest) {
      longest = columns;
      widest = block;
    }
    block.textContent = text.slice(start, end);
    fragment.append(block);
    start = end;
  }
  if (widest) {
    widest.style.contentVisibility = 'visible';
  }
  pre.replaceChildren(fragment);
}

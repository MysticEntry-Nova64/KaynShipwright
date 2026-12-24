// The sidebar inputs own visibility. Reuse their change events and redraw paths.
const layers = [
  ['showGrid', 'Grid', 'Canvas grid', 'M6 2v16M14 2v16M2 6h16M2 14h16'],
  [
    'showBounds',
    'Outline',
    'Hull outline and engines',
    'M10 1 17 14 13 13 12 16H8L7 13 3 14Z M8 18v1m4-1v1',
  ],
  ['showShield', 'Shield', 'Shield radius', 'M10 2 17 5v5q0 5-7 8-7-3-7-8V5Z'],
  ['showLabels', 'Labels', 'All mount labels', 'M2 3h8l8 8-7 7-9-9Z M6 6h1v1H6Z'],
  ['overlayVisible', 'Reference', 'Reference ship', 'M2 6 10 2 18 6 10 10Z M2 10l8 4 8-4M2 14l8 4 8-4'],
] as const;
export function installLayerButtons() {
  const group = document.getElementById('canvasLayers')!;
  const panel = document.getElementById('overlayPrefs')!;
  let syncReference = () => {};
  for (const [id, label, description, path] of layers) {
    const source = document.getElementById(id) as HTMLInputElement;
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'layer-' + id;
    button.setAttribute('aria-label', description);
    button.setAttribute('aria-controls', id === 'showGrid' ? 'viewport' : 'canvas');
    button.innerHTML = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg><b>${label}</b>`;
    const sync = () => button.setAttribute('aria-pressed', String(source.checked));
    button.onclick = () => source.click();
    source.addEventListener('change', sync);
    sync();
    if (id === 'overlayVisible') {
      syncReference = () => {
        if (button.hidden !== panel.hidden) {
          button.hidden = panel.hidden;
        }
        if (button.getAttribute('aria-pressed') !== String(source.checked)) {
          sync();
        }
      };
      syncReference();
    }
    group.append(button);
  }
  return syncReference;
}

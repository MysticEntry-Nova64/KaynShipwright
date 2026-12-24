export const scales = [80, 90, 100, 110, 125, 150];
export const densities = ['compact', 'standard', 'comfortable'];
export function validScale(value: unknown) {
  return typeof value === 'number' && scales.includes(value) ? value : 100;
}
// Keep a full editing row and both panels available. Use a smaller preset
// only while constrained. The stored request survives window changes.
export function fitScale(request: number, width: number, height: number) {
  const limit = Math.min(validScale(request), (width * 100) / 1040, (height * 100) / 625);
  return scales.filter((x) => x <= limit).pop() ?? scales[0];
}
type Bridge = { factor: () => number; resize: (n: number) => void };

function update() {
  const root = document.documentElement;
  const api = (window as Window & { uiScale?: Bridge }).uiScale;
  if (!api) {
    return;
  }
  // Startup and editor use separate bundles. Keep preview state on the same root.
  const requested = validScale(Number(root.dataset.requestedScale));
  const factor = api.factor();
  const actual = fitScale(requested, Math.round(innerWidth * factor), Math.round(innerHeight * factor));
  if (Math.abs(actual - factor * 100) > 0.01) {
    api.resize(actual);
  }
  const message =
    actual === requested ? '' : actual + '% fits this window. Enlarge it to use ' + requested + '%.';
  const note = document.getElementById('scaleNote');
  if (note && note.textContent !== message) {
    note.textContent = message;
  }
  // Window changes often stay inside one scale preset.
  if (root.dataset.interfaceScale !== String(actual)) {
    root.dataset.interfaceScale = String(actual);
  }
}
export function setRootPreference(key: string, value: string) {
  const values = document.documentElement.dataset;
  if (values[key] !== value) {
    values[key] = value;
  }
}
export function displayLayout(scale: number, density: string) {
  setRootPreference('requestedScale', String(validScale(scale)));
  setRootPreference('density', density);
  update();
}
export function watchLayout() {
  window.addEventListener('resize', update);
}

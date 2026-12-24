import { setCaption } from './canvas-frame.ts';
import { setHidden } from './control-state.ts';
import type { Project } from './core';
import type { Selection } from './geometry';
import { scanFor } from './scan-radius';

const help = {
  collision:
    'The purple circle helps the game detect nearby hits. Fit encloses the outline and full shield circle, including offsets. Undo restores your setting.',
  vertex:
    'The green outline defines hull contact. Move this point to follow the artwork. The last point connects to the first.',
  shield: 'Move the square to shift the center. Forward is toward the bow. Port is left.',
  radius:
    'The blue circle shows shield reach. The solid arc shows coverage. Moving the center can put the edge beyond the scan.',
  engine:
    'Position is relative to the hull center. Forward is toward the bow and port is left. Exhaust points toward the bow at 0° and aft at 180°.',
};
const idle: Record<string, string> = {
  bounds:
    'The green outline defines hull contact. Select a point to move it, or select the purple handle to edit the collision scan radius.',
  shield: 'Select the square to move the center or the blue dot to resize.',
  engines:
    'Select an engine from Edit tools or on the canvas. Choose Add engine to place one by click or coordinates.',
};
const hints: Record<string, string> = {
  'Shield forward': help.shield,
  'Shield port': help.shield,
  'Shield radius': help.radius,
  Forward:
    'Distance from the hull center along the ship. Positive values move the engine toward the bow.',
  Port: 'Sideways distance from the hull center. Positive values move the engine to the left when facing the bow.',
  'Exhaust direction °': 'Direction of the exhaust. Use 0° toward the bow or 180° toward the stern.',
  'Engine width':
    'Width of the engine marker across the exhaust. A zero-size marker may be intentional.',
  'Exhaust length': 'Length of the exhaust marker from the engine along its direction.',
  'Contrail size': 'Size of the trail left by this engine.',
  'Engine style':
    'The visual style ID used by Starsector. Use the exact style ID, including capitalization.',
};
export function explainField(title: string) {
  if (hints[title]) {
    document.getElementById('geometryHint')!.textContent = hints[title];
  }
}
export function renderContext(project: Project, mode: string, s: Selection | null) {
  const get = (id: string) => document.getElementById(id)!;
  setCaption(get('geometryHint'), s ? help[s.kind] : (idle[mode] ?? ''));
  const card = get('scanCoverage');
  setHidden(card, mode !== 'bounds' && mode !== 'shield');
  if (card.hidden) {
    return;
  }
  const scan = scanFor(project);
  let detail = document.getElementById('scanReason');
  if (!detail) {
    detail = document.createElement('p');
    detail.id = 'scanReason';
    card.append(detail);
  }
  detail.textContent = scan?.inactive
    ? 'Special defense selected. Stored shield geometry is inactive.'
    : scan?.outsideShield
      ? 'Blue shows shield reach. Purple shows the current scan. Fit only enlarges the scan.'
      : '';
  detail.hidden = !detail.textContent;
  get('scanFit').hidden = !scan?.warning;
  get('scanNumbers').hidden = !scan?.warning;
  get('scanNow').parentElement!.hidden = s?.kind === 'collision';
  get('scanHull').textContent = !scan
    ? 'Coverage unavailable'
    : !scan.hasBounds
      ? '– No hull outline'
      : scan.outsideHull
        ? '⚠ Hull outline extends outside'
        : '✓ Hull outline enclosed';
  get('scanShield').textContent = !scan
    ? ''
    : !scan.shield
      ? '– No shield radius'
      : scan.outsideShield
        ? '⚠ Shield extends outside'
        : '✓ Shield enclosed';
  for (const [id, bad] of [
    ['scanHull', scan?.outsideHull],
    ['scanShield', scan?.outsideShield],
  ] as const) {
    get(id).classList.toggle('outside', !!bad);
  }
  if (!scan) {
    return;
  }
  const format = (n: number) =>
    n.toLocaleString(undefined, { maximumSignificantDigits: 15, useGrouping: false });
  get('scanNow').textContent = format(scan.current);
  get('scanSuggested').textContent = format(scan.recommendation);
  get('scanCaption').textContent = s?.kind === 'collision' ? 'Scan coverage' : 'Collision scan radius';
}

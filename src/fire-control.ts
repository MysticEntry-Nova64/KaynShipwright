import type { Preset } from './loadouts.ts';
export function controllerGuide(group: Preset['groups'][number] | undefined, count: number) {
  if (!group || count === 0) {
    return 'No fitted weapons in this group. Assign a weapon in Loadouts.';
  }
  const activation = group.auto
    ? 'Autofire enabled · Check whether the controller has acquired a valid target.'
    : 'Autofire off in this fit · Select the group to fire manually or enable autofire. Ship AI may change this.';
  return (
    activation +
    (group.mode === 'ALTERNATING' && count > 1
      ? ' Alternating · Try separate trigger presses if one slot stays silent.'
      : '')
  );
}

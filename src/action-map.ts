import { toolRoutes } from './tool-catalog.ts';
export const tools = [
  ['weapons', 'Weapons', 'mounts slots'],
  ['engines', 'Engines', 'exhaust thrusters'],
  ['shield', 'Shield', 'radius center'],
  ['bounds', 'Collision bounds', 'outline vertices'],
] as const;
export type Tool = (typeof tools)[number][0];
export type Action = {
  id: string;
  name: string;
  aliases: string;
  area: string;
  command?: string;
  field?: string;
  tool?: Tool;
  objectId?: string;
  engineIndex?: number;
};
export const routes: Action[] = [
  {
    id: 'settings',
    name: 'Settings',
    aliases:
      'appearance theme skin preferences colors colours harbor graphite folio contrast motion help delay interface scale workspace density compact comfortable text size editor controls editor options',
    area: 'Workspace',
  },
  {
    id: 'focusCanvas',
    name: 'Return to canvas',
    aliases: 'focus canvas resume editing',
    area: 'Workspace',
  },
  {
    id: 'nudgeStep',
    name: 'Keyboard movement',
    aliases:
      'nudge step movement increment arrows arrow keys move object precision distance per key press arrow key movement',
    area: 'Settings',
  },
  {
    id: 'shipDetails',
    name: 'Ship definition & scale',
    aliases: 'name class resize identity',
    area: 'Tools',
  },
  { id: 'layerControls', name: 'Layers', aliases: 'labels outline visibility', area: 'Tools' },
  {
    id: 'placementControls',
    name: 'Add weapon mounts',
    aliases: 'place mirror',
    area: 'Tools',
    tool: 'weapons',
  },
  { id: 'mountSearch', name: 'Find mount', aliases: 'search list', area: 'Tools', tool: 'weapons' },
  {
    id: 'helpAction',
    name: 'Tool help & colors',
    aliases:
      'guide controls help colours select multiple objects together group ctrl click ctrl+click shift drag box area multi-select',
    area: 'Dialog',
  },
  { id: 'compareScale', name: 'Compare size', aliases: 'reference scale', area: 'Dialog' },
  {
    id: 'starsectorImport',
    name: 'Import from Starsector',
    aliases: 'ship folder library game mod files browse mods',
    area: 'Dialog',
  },
  ...Object.entries({
    reviewExport: 'Export',
    save: 'Save project',
    saveAs: 'Save as',
    saveSelected: 'Save selected',
    saveAll: 'Save all projects',
    export: 'Export .ship',
    exportSelected: 'Export selected',
    exportPackage: 'Export package',
    exportShipsAll: 'Export all .ship layouts',
    exportAll: 'Export all design packages',
  }).map(([id, name]) => ({
    id,
    name,
    area: 'Files',
    aliases: id === 'reviewExport' ? 'review export layout package' : 'files',
  })),
  {
    id: 'inspector',
    name: 'Inspector & export checks',
    aliases: 'properties warnings errors validation something is wrong',
    area: 'Workspace',
  },
  {
    id: 'resetWorkspace',
    name: 'Reset workspace',
    aliases: 'restore window size panels default layout studio start over',
    area: 'Workspace',
  },
  { id: 'showGrid', name: 'Canvas grid', aliases: 'hide grid show toggle', area: 'Tools' },
  { id: 'keys', name: 'Canvas shortcuts', aliases: 'keyboard mapping hotkeys', area: 'Workspace' },
  {
    id: 'raw',
    name: 'ShipData',
    aliases: 'view hull data ship underlying raw json .ship source inspect',
    area: 'Dialog',
  },
  {
    id: 'referenceShip',
    name: 'Reference layers',
    aliases:
      'reference ship overlay layers compare designs measure ruler png lock rotate opacity precision snap alignment',
    area: 'Tools',
  },
  {
    id: 'hullmods',
    name: 'Hull modifications',
    aliases:
      'hullmods hull mods permanent built-in heavy armor reinforced bulkheads auxiliary thrusters shield conversion hardened shields extended shields accelerated shields hull mod library',
    area: 'ShipData',
  },
  {
    id: 'statisticsView',
    name: 'Ship statistics',
    aliases:
      'edit stats hull class template armor hitpoints structure mass acceleration cargo crew operations logistics fuel burn supplies',
    area: 'ShipData',
  },
  {
    id: 'campaignView',
    name: 'Campaign performance',
    aliases:
      'expedition planning travel range fuel consumption supplies maintenance combat readiness cargo crew recovery fleet burn logistics',
    area: 'ShipData',
  },
  {
    id: 'performanceView',
    name: 'Performance',
    aliases:
      'effective ship statistics compare performance hull integrity armor armour turn rate flux capacity dissipation shield deployment time',
    area: 'ShipData',
  },
  {
    id: 'firingCheck',
    name: 'Firing diagnostics',
    aliases: 'weapon aim path fire range arc shoot groups',
    area: 'ShipData',
  },
  {
    id: 'inventoryCheck',
    name: 'Inspect equipment',
    aliases: 'inventory search stock hidden items',
    area: 'ShipData',
  },
  {
    id: 'loadouts',
    name: 'Loadouts',
    aliases: 'variant variants fitting presets equipment flux vents capacitors groups',
    area: 'ShipData',
  },
  {
    id: 'gameBrowser',
    name: 'ShipData · Browse game data',
    aliases:
      'database browse ship data game browser hulls skins variants fighter wings catalog compare skins base hull compatibility inspection',
    area: 'Dialog',
  },
  {
    id: 'dataBrowser',
    name: 'Browse open designs',
    aliases: 'open designs library search hulls',
    area: 'Dialog',
  },
  ...toolRoutes,
  {
    id: 'outlineSnap',
    tool: 'bounds',
    name: 'Outline snap',
    aliases: 'grid edge mirror paired vertices',
    area: 'Tools',
  },
  {
    id: 'mass',
    name: 'Mass',
    aliases: 'hull mass toggle show hide check center of mass centre marker pivot',
    area: 'Workspace',
  },
  {
    id: 'systemIndex',
    name: 'System compatibility',
    aliases: 'browse systems system browser inspect abilities',
    area: 'ShipData',
  },
  { id: 'skimmerInfo', name: 'Phase Skimmer', aliases: 'displacer', area: 'ShipData' },
  { id: 'lidarInfo', name: 'Lidar Array', aliases: 'lidararray invictus', area: 'ShipData' },
  { id: 'flakInfo', name: 'Canister Flak', aliases: 'canister_flak', area: 'ShipData' },
  {
    id: 'systems',
    name: 'Ship systems & defenses',
    aliases:
      'accelerated ammo feeder ammofeed phase cloak phasecloak damper field special defense defence plasma jets burn drive temporal shell maneuvering jets abilities',
    area: 'Tools',
  },
  {
    id: 'docks',
    name: 'Docks · launch bays',
    aliases:
      'docking hangar carrier fighter bays landing ports drone wing capacity flight deck individual fighter wings built-in wings fitted wings carrier loadout',
    area: 'Tools',
  },
  {
    id: 'assembly',
    name: 'Ship assembly',
    aliases:
      'propulsion engine sections engine contribution thrust crew quarters personnel capacity accommodation berths marines fuel sections fuel storage fuel tanks cargo sections cargo storage detachable holds collision inspection topology scan overlap touching sections reactor flux capacity backup section ballistic damage redundancy parent support shield generator dissipation share component performance measured RC10 examples combat performance fleet workload section workload combat properties autonomous component weapons inspect shields attach sections modular ship damage preview standalone export align sections snap parts',
    area: 'Ship definition',
  },
  {
    id: 'origin',
    name: 'Hull center',
    aliases: 'move edit hull centre pivot origin',
    area: 'Ship definition',
  },
  { id: 'name', name: 'Ship name', aliases: 'change ship name rename', area: 'Ship definition' },
  {
    id: 'scale',
    name: 'Ship size',
    aliases: 'scale factor make ship bigger smaller resize percent',
    area: 'Ship definition',
  },
  { id: 'hullId', name: 'Hull ID', aliases: 'identifier ship id', area: 'Ship definition' },
  {
    id: 'spritePath',
    name: 'Sprite path',
    aliases: 'change image png graphics',
    area: 'Ship definition',
  },
  { id: 'class', name: 'Hull class', aliases: 'ship size', area: 'Ship definition' },
  ...tools.map(([tool, name, aliases]) => ({ id: tool, tool, name, aliases, area: 'Editing tool' })),
];
export function lookup(id: string) {
  const item = routes.find((route) => route.id === id);
  if (!item) {
    throw Error('Unknown action ' + id);
  }
  return item;
}
export function objectAction(id: string): Action {
  return { id: 'object', name: id, objectId: id, tool: 'weapons', aliases: '', area: 'Selected design' };
}
export function matches(query: string, ids: readonly string[] = []): Action[] {
  const text = query.trim().toLowerCase();
  const words = text.split(/\s+/);
  const hits = routes.filter((action) =>
    words.every((word) => (action.name + ' ' + action.aliases).toLowerCase().includes(word)),
  );
  if (!text) {
    return hits;
  }
  // Exact labels outrank aliases. Keep a huge design out of the default menu.
  const rank = (action: Action) =>
    action.name.toLowerCase() === text ? 0 : action.name.toLowerCase().startsWith(text) ? 1 : 2;
  const objects = ids
    .filter((id) => id.toLowerCase().startsWith(text))
    .sort((a, b) => Number(b.toLowerCase() === text) - Number(a.toLowerCase() === text))
    .slice(0, 8)
    .map(objectAction);
  return [...hits, ...objects].sort((a, b) => rank(a) - rank(b));
}

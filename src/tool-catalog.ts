import type { Tool, Action } from './action-map.ts';
import type { Selection } from './geometry.ts';

export type Command = {
  id: string;
  tool: Tool;
  name: string;
  label: string;
  aliases: string;
  here?: string;
  point?: boolean;
  subject?: 'engine' | 'vertex' | 'mount';
  needs?: 'bounds' | 'on' | 'off';
  sideOnly?: boolean;
};
export const commands: Command[] = [
  {
    id: 'placeMount',
    tool: 'weapons',
    name: 'Place mount',
    label: 'Place mount',
    aliases: 'add weapon slot',
    point: true,
    here: 'Place mount here',
  },
  {
    id: 'addEmitter',
    tool: 'weapons',
    name: 'Add system emitter',
    label: '+ Emitter',
    aliases: 'system attachment point canister flak emitter',
    point: true,
    here: 'Add emitter here',
  },
  {
    id: 'addDish',
    tool: 'weapons',
    name: 'Add Lidar dish',
    label: '+ Dish',
    aliases: 'lidardish decorative attachment',
    point: true,
    here: 'Add Lidar dish here',
  },
  {
    id: 'copyMount',
    tool: 'weapons',
    name: 'Mirror mount',
    label: 'Mirror copy',
    aliases: 'copy slot',
    subject: 'mount',
  },
  {
    id: 'removeMount',
    tool: 'weapons',
    name: 'Delete mount',
    label: 'Delete',
    aliases: 'remove slot',
    subject: 'mount',
  },
  {
    id: 'addEngine',
    tool: 'engines',
    name: 'Add engine',
    label: '+ Add engine',
    aliases: 'new thruster place',
    point: true,
    here: 'Add engine here',
  },
  {
    id: 'copyEngine',
    tool: 'engines',
    name: 'Duplicate engine',
    label: 'Duplicate',
    aliases: 'copy',
    subject: 'engine',
  },
  {
    id: 'mirrorEngine',
    tool: 'engines',
    name: 'Mirror engine',
    label: 'Mirror',
    aliases: 'copy opposite',
    subject: 'engine',
  },
  {
    id: 'deleteEngine',
    tool: 'engines',
    name: 'Delete engine',
    label: 'Delete',
    aliases: 'remove',
    subject: 'engine',
  },
  {
    id: 'moveShield',
    tool: 'shield',
    name: 'Move shield center',
    label: 'Move center',
    aliases: 'reposition centre',
    point: true,
    here: 'Set shield center here',
  },
  {
    id: 'editRadius',
    tool: 'shield',
    name: 'Shield radius',
    label: 'Edit radius',
    aliases: 'resize shield size',
    here: 'Select shield radius',
  },
  {
    id: 'enableShield',
    tool: 'shield',
    name: 'Enable shield circle',
    label: 'Enable circle',
    aliases: 'add shield on',
    needs: 'off',
  },
  {
    id: 'disableShield',
    tool: 'shield',
    name: 'Remove shield and circle',
    label: 'Remove shield',
    aliases: 'remove shield off disable shield circle',
    needs: 'on',
    here: 'Remove shield and circle (radius 0)',
  },
  {
    id: 'insertVertex',
    tool: 'bounds',
    name: 'Insert vertex',
    label: '+ Insert vertex',
    aliases: 'add point edge',
    point: true,
    here: 'Insert vertex on nearest edge',
    needs: 'bounds',
  },
  {
    id: 'deleteVertex',
    tool: 'bounds',
    name: 'Delete vertex',
    label: 'Delete vertex',
    aliases: 'remove point',
    subject: 'vertex',
  },
  {
    id: 'scanRadius',
    tool: 'bounds',
    name: 'Collision scan radius',
    label: 'Scan radius',
    aliases: 'collision radius fit purple circle hull coverage shield interception scan compatibility',
    here: 'Select collision scan radius',
  },
  {
    id: 'traceOutline',
    tool: 'bounds',
    name: 'Generate from artwork',
    label: 'Generate from artwork…',
    aliases: 'generate outline trace sprite bounds auto png',
    sideOnly: true,
  },
  {
    id: 'rectangle',
    tool: 'bounds',
    name: 'Create rectangle outline',
    label: 'Rectangle…',
    aliases: 'replace bounds sprite',
  },
  {
    id: 'clearOutline',
    tool: 'bounds',
    name: 'Clear outline',
    label: 'Clear…',
    aliases: 'remove bounds',
    needs: 'bounds',
    here: 'Clear outline…',
  },
];
const fields: [Tool, string, string, string][] = [
  ['weapons', 'slotId', 'Mount ID', 'slot identifier'],
  ['weapons', 'forward', 'Mount forward', 'position'],
  ['weapons', 'port', 'Mount port', 'position'],
  ['weapons', 'slotCategory', 'Mount category', 'type'],
  ['weapons', 'slotSize', 'Mount size', 'slot'],
  ['weapons', 'slotMount', 'Mount style', 'mount type'],
  ['weapons', 'angle', 'Mount direction', 'angle'],
  ['weapons', 'arc', 'Firing arc', 'mount arc'],
  ['engines', 'Forward', 'Engine forward', 'position'],
  ['engines', 'Port', 'Engine port', 'position'],
  ['engines', 'Exhaust direction °', 'Exhaust direction', 'engine angle'],
  ['engines', 'Engine width', 'Engine width', 'thruster'],
  ['engines', 'Exhaust length', 'Exhaust length', 'engine length'],
  ['engines', 'Contrail size', 'Contrail size', 'engine trail'],
  ['engines', 'Engine style', 'Engine style', 'thruster style'],
  ['shield', 'Shield type', 'Shield type', 'front omni standalone defense'],
  [
    'shield',
    'Shield preview',
    'Effective shield',
    'effective coverage preview shield deployment variant shield',
  ],
  ['shield', 'Shield coverage', 'Shield coverage', 'shield arc angle'],
  ['shield', 'Shield forward', 'Shield center', 'shield centre forward'],
  ['shield', 'Shield port', 'Shield port', 'offset'],
  ['bounds', 'Vertex forward', 'Vertex forward', 'bounds point'],
  ['bounds', 'Vertex port', 'Vertex port', 'bounds point'],
];
export const toolRoutes: Action[] = [
  ...commands.map(({ id, name, tool, aliases }) => ({
    id,
    name,
    tool,
    aliases,
    area: 'Tool actions',
    command: id,
  })),
  ...fields.map(([tool, field, name, aliases]) => ({
    id: 'property-' + field,
    field,
    name,
    tool,
    aliases,
    area: 'Properties',
  })),
];
export function available(
  t: Tool,
  s: Selection | null,
  mount: boolean,
  bounds: boolean,
  shield: boolean,
) {
  return commands.filter(
    (a) =>
      a.tool === t &&
      (!a.subject || (a.subject === 'mount' ? mount : s?.kind === a.subject)) &&
      (!a.needs || (a.needs === 'bounds' ? bounds : a.needs === 'on' ? shield : !shield)),
  );
}
export function survivingSelection(
  s: Selection | null,
  engineCount: number,
  vertexCount: number,
  changed?: string,
) {
  if (!s) {
    return null;
  }
  if (s.kind === 'engine' || s.kind === 'vertex') {
    if (
      changed === s.kind ||
      s.index < 0 ||
      s.index >= (s.kind === 'engine' ? engineCount : vertexCount)
    ) {
      return null;
    }
  }
  return s;
}

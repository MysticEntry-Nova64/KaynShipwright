import { scanFor } from './scan-radius.ts';
import { lookup, matches, objectAction, type Action, type Tool } from './action-map.ts';
import { validate, type Project, type IssueTarget } from './core.ts';

export function checkDesign(project: Project) {
  const targets: { error: IssueTarget[]; warning: IssueTarget[] } = { error: [], warning: [] };
  const result = validate(project, (kind, index, target) => {
    targets[kind][index] = target;
  });
  function line(text: string, kind: 'error' | 'warning', index: number) {
    const target = targets[kind][index];
    if (target && 'engineIndex' in target) {
      const engineIndex = target.engineIndex;
      return {
        text: 'Engine ' + (engineIndex + 1) + ' has a zero-size marker. It will be preserved.',
        kind,
        action: { ...lookup('engines'), engineIndex },
      };
    }
    const action =
      target && ('objectId' in target ? objectAction(target.objectId) : lookup(target.field));
    return { text, kind, action };
  }
  const scan = scanFor(project);
  const warning = scan?.warning;
  const lines = [
    ...result.errors.map((text, i) => line(text, 'error', i)),
    ...result.warnings.map((text, i) => line(text, 'warning', i)),
  ];
  if (warning) {
    result.warnings.push(warning);
    lines.push({ text: warning, kind: 'warning', action: lookup('scanRadius') });
  }
  return { ...result, lines };
}
type Host = {
  returnToCanvas: () => void;
  statisticsView?: () => void;
  campaignView?: () => void;
  performanceView?: () => void;
  loadouts?: (mods?: boolean, view?: string) => void;
  systems?: (initial: string) => void;
  ids: () => string[];
  runFile: (id: string) => void;
  select: (id: string) => void;
  reveal: () => void;
  engine: (index: number) => void;
  route: (action: Action) => void;
  cancel: () => void;
  revealTools: () => void;
};
export function createNavigation(host: Host) {
  const get = (id: string) => document.getElementById(id)!;
  let highlighted: HTMLElement | undefined, timer: number | undefined;
  function show(node: HTMLElement) {
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: node.closest('.object-sidebar') ? 'center' : 'nearest' });
    highlighted?.classList.remove('located');
    clearTimeout(timer);
    highlighted = node;
    node.classList.add('located');
    timer = window.setTimeout(() => node.classList.remove('located'), 1800);
  }
  function change(id: string, value: string) {
    const select = get(id) as HTMLSelectElement;
    if (select.value === value) {
      return;
    }
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function go(action: Action) {
    if (document.querySelector('dialog[open]')) {
      return;
    }
    const { id, tool, objectId } = action;
    if (action.area === 'Files') {
      get('findAction').focus();
      return host.runFile(id);
    }
    if (objectId !== undefined && !host.ids().includes(objectId)) {
      return;
    }
    if (id === 'focusCanvas') {
      return host.returnToCanvas();
    }
    if (id === 'settings' || id === 'nudgeStep') {
      get('findAction').focus();
      get('brandSettings').click();
      if (id === 'nudgeStep') {
        show(get(id));
      }
      return;
    }
    host.cancel();
    if (id === 'statisticsView') {
      get('findAction').focus();
      return host.statisticsView?.();
    }
    if (id === 'campaignView') {
      get('findAction').focus();
      return host.campaignView?.();
    }
    if (id === 'performanceView') {
      get('findAction').focus();
      return host.performanceView?.();
    }
    if (['loadouts', 'hullmods', 'inventoryCheck', 'firingCheck'].includes(id)) {
      get('findAction').focus();
      return host.loadouts?.(id === 'hullmods', id);
    }
    if (id === 'systemIndex' || id === 'skimmerInfo' || id === 'lidarInfo' || id === 'flakInfo') {
      get('findAction').focus();
      return host.systems?.(
        id === 'systemIndex'
          ? ''
          : id === 'skimmerInfo'
            ? 'displacer'
            : id === 'lidarInfo'
              ? 'lidararray'
              : 'canister_flak',
      );
    }
    if (tool) {
      change('editTool', tool);
    }
    if (action.field || action.command) {
      return host.route(action);
    }
    if (objectId !== undefined) {
      host.select(objectId);
      host.reveal();
      return show(get('slotId'));
    }
    if (action.engineIndex !== undefined) {
      host.reveal();
      host.engine(action.engineIndex);
      return show(
        document.querySelector<HTMLElement>('#geometryFields input[data-field="Engine width"]') ??
          get('inspector'),
      );
    }
    if (id === tool) {
      host.revealTools();
      return show(get('editTool'));
    }
    if (id === 'inspector') {
      host.reveal();
    }
    const target = id.startsWith('.') ? document.querySelector<HTMLElement>(id)! : get(id);
    if (target.closest('.object-sidebar')) {
      host.revealTools();
    }
    const details = target.closest('details');
    if (details && !details.classList.contains('file-menu')) {
      details.open = true;
    }
    if (target instanceof HTMLDetailsElement) {
      return show(target.querySelector('summary')!);
    }
    if (target instanceof HTMLButtonElement) {
      if (target.disabled) {
        return;
      }
      get('findAction').focus();
      return target.click();
    }
    show(target);
  }
  return {
    go,
    tool: (id: Tool) => go(lookup(id)),
    search: (text: string) => matches(text, text.trim() ? host.ids() : []),
  };
}
export type Navigation = ReturnType<typeof createNavigation>;

import { pickerInput } from './picker-input.ts';
import { hullToImage, readHullLocation } from './coordinate-spaces.ts';
import { setHidden, setDisabled } from './control-state';
import { pngReference } from './png-reference';
import { takeSelectedFile } from './file-selection.ts';
import { inputTarget } from './hit-area';
import { addDish, geometrySummary, isDish, dishSummary, moveBinding } from './attachments';
import { makeEmitter, emitterIssue } from './emitters';
import { installGuidance } from './guidance';
import { installReset } from './reset-workspace';
import { recoveryIndicator } from './recovery-indicator';
import { installStudioUI } from './studio-ui';
import { installDialogArtwork } from './dialog-artwork';
import { choosePackageMetadata, packageSettings, restorePackageSettings } from './package-dialog';
import { RecoveryWriter, drainForExit } from './recovery-writer';
import { outlineForProject } from './auto-outline';
import { previewPNG } from './preview';
import type { WorkspaceSnapshot, DesktopAPI } from './desktop-api';
import { preparePNGDrop, DROP_BYTES } from './png-drop';

import { installShipLibrary } from './ship-library';

import { installStartup } from './startup';
import { lookup } from './action-map';
import { installSettings } from './settings';
import { createNavigation, checkDesign } from './navigation';
import { installFind } from './find';
import { installInspector, anchoredBox } from './inspector';
import { mountRows } from './mount-rows';

import { DocumentSession } from './document-session';

import { GestureController } from './gesture';

import { installPrecision } from './precision-ui';
import { installGeometry } from './geometry-editor';

import { drawReferences, loadReference, refreshReferenceSprites } from './references';

import {
  type Project,
  type Slot,
  type Point,
  type Locations,
  categories,
  clone,
  copyProject,
  fromShip,
  History,
  mirror,
  moveSlot,
  nextId,
  parseProject,
  resize,
  toGame,
  toScreen,
  toShip,
  validate,
} from './core';

declare global {
  interface Window {
    desktop?: DesktopAPI;
  }
}

installStartup(window.desktop);
installDialogArtwork();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const val = (id: string) => $<HTMLInputElement>(id).value;

const set = (id: string, v: unknown) => {
  $<HTMLInputElement>(id).value = String(v);
};

const on = (id: string, fn: () => void) =>
  $(id).addEventListener('click', () => {
    try {
      gestures.finish();

      fn();
    } catch (e) {
      status(String(e));
    }
  });

const svg = document.getElementById('canvas') as unknown as SVGSVGElement;

import { CanvasFrame, setCaption } from './canvas-frame';
import { write, mountGeometry } from './svg-patch';
import { Viewport, previewQueue } from './viewport';
const viewport = new Viewport(svg);
const previews = previewQueue(
  draw,
  (cb) => requestAnimationFrame(cb),
  (id) => cancelAnimationFrame(id),
);
import { MarkerBuild } from './marker-build';
const frame = new CanvasFrame(svg);

const NS = 'http://www.w3.org/2000/svg';

const gestures = new GestureController(svg);

let project: Project,
  history: History,
  selected = '',
  zoom = 1,
  dirty = false;

let session = new DocumentSession();

let historyRevisions: number[] = [];

let saveInFlight = false;

interface DesignDocument {
  id: string;
  project: Project;
  dirty: boolean;
  history: History;
  session: DocumentSession;
  revisions: number[];
  selected: string;
  zoom: number;
  tool: string;
  example?: boolean;
  autoAttempted: boolean;
  outlineTask?: Promise<void>;
}
const droppedDesigns: DesignDocument[] = [];
let activeDrop = -1,
  workspaceReady = false,
  recoveryTimer: ReturnType<typeof setTimeout> | undefined;
const indicator = recoveryIndicator($('workspaceState'));
const recoveryWriter = new RecoveryWriter<WorkspaceSnapshot>(
  (value) => window.desktop!.workspaceWrite(value),
  (outcome) => {
    if (!outcome.ok) {
      indicator.failed(outcome.error);
    } else if (!recoveryTimer) {
      indicator.ready();
    }
  },
);
function selectMount(id: string) {
  if (mountError) {
    status('Selected ' + id);
  }
  geometry.cancel();
  gestures.finish();
  selected = id;
  if (history) {
    mountChoices.set(history.items[history.index], id);
  }
  render();
}
const studioUI = installStudioUI({
  selectMount,

  runFile,
  choices: () =>
    droppedDesigns.map((d, index) => ({
      id: d.id,
      name: d.project.hull.hullName,
      detail: d.project.hull.hullId + ' · ' + d.project.hull.hullSize,
      image: d.project.image,
      dirty: d.dirty,
      current: index === activeDrop,
    })),
  exportState(ids) {
    const docs = droppedDesigns.filter((d) => ids.includes(d.id));
    const active = docs.filter(Boolean);
    return {
      names: active.map((d) => d.project.hull.hullName),
      mounts: active.reduce((n, d) => n + d.project.hull.weaponSlots.length, 0),
      issues: active.flatMap((d) => {
        const hullId = d.project.hull.hullId;
        const duplicate =
          active.findIndex(
            (other) => other.project.hull.hullId.toLowerCase() === hullId.toLowerCase(),
          ) !== active.indexOf(d);
        const lines = checkDesign(d.project).lines.slice();
        if (duplicate) {
          lines.unshift({
            kind: 'error',
            text: 'Duplicate hull ID. Give this ship a unique ID before writing both files.',
            action: lookup('hullId'),
          });
        }
        return lines.map((line) => ({
          kind: line.kind,
          text: d.project.hull.hullName + ' (' + hullId + ') · ' + line.text,
          open: () => {
            const index = droppedDesigns.indexOf(d);
            if (index < 0) {
              return;
            }
            openDropped(index);
            navigation.go(line.action ?? lookup('inspector'));
          },
        }));
      }),
    };
  },
});
const updateRows = mountRows($('mountList'), selectMount);
import { tabScroll } from './tab-scroll';
const scrollState = tabScroll($('mountList'), $<HTMLInputElement>('mountSearch'));
let filterChanged = false;
let toolsPending = false;
let checksPending = false;

// Rebuild from the active document before scroll and group selection are restored.
function restorePanels() {
  if (toolsPending && document.body.dataset.layout !== 'focus') {
    toolsPending = false;
    updateRows(project.hull.weaponSlots, selected, project);
    studioUI.filter();
  }
  studioUI.picker(project, selected);
  if (checksPending && !$('inspector').hidden) {
    checksPending = false;
    refreshIssues(checkDesign(project).lines);
  }
}
const inspector = installInspector(
  () => gestures.finish(),
  () => {
    if (project) {
      restorePanels();
      draw();
      scrollState.restore();
    }
  },
);
const navigation = createNavigation({
  runFile,
  returnToCanvas: () => precision.returnToCanvas(),
  statisticsView: showStatistics,
  campaignView: () => showPerformance(true),
  performanceView: showPerformance,
  systems: showSystems,
  loadouts: manageLoadouts,
  ids: () => project?.hull.weaponSlots.map((s) => s.id) ?? [],
  select: selectMount,
  engine: (index) => geometry.engine(index),
  route: (action) => geometry.route(action),
  cancel: () => geometry.cancel(),
  revealTools: inspector.revealTools,
  reveal: inspector.reveal,
});
installFind(navigation);
import { installLayerButtons } from './layer-buttons';
const syncReferenceButton = installLayerButtons();
installGuidance();
import { installMarker, installSize } from './size-controls';
const sizeControl = installSize(() => project.hull);
const massMarker = installMarker(svg, () => project.hull, viewport);
import { browse } from './browse';
on('dataBrowser', () =>
  browse(
    droppedDesigns.map((d) => d.project),
    activeDrop,
    openDropped,
    () => navigation.go(lookup('starsectorImport')),
  ),
);
import { installOverlay } from './overlay';
const guide = installOverlay(droppedDesigns, () => activeDrop, draw, scheduleRecovery);
import { showData } from './raw';
import { openGameBrowser } from './game-browser';
on('gameBrowser', () => openGameBrowser(project.hull.hullId));
import { openLoadouts } from './loadout-ui';
import { initial, rebind } from './loadouts';
import { compareVariants } from './variant-compare';
import { editStatistics } from './statistics-ui';
import { classes, type Size } from './statistics';
function showStatistics(requested?: Size) {
  precision.stop();
  geometry.cancel();
  rememberDrop();
  const original = project;
  if (project.hull.hullSize === 'FIGHTER' && !requested) {
    status('Fighters use wing configuration. Choose a standard ship class first.');
    return;
  }
  editStatistics(
    project,
    (draft) => {
      if (original !== project) {
        return;
      }
      Object.assign(project, draft);
      commit();
      status('Ship statistics applied. Undo restores the previous configuration.');
    },
    requested,
  );
}
on('statisticsView', showStatistics);
on('definitionStats', showStatistics);
function showPerformance(campaign = false) {
  precision.stop();
  geometry.cancel();
  rememberDrop();
  compareVariants(
    project,
    initial(project),
    true,
    campaign,
    droppedDesigns.filter((_, i) => i !== activeDrop).map((d) => d.project),
  );
}
on('performanceView', showPerformance);
function manageLoadouts(mods = false, view?: string) {
  precision.stop();
  geometry.cancel();
  rememberDrop();
  const original = project;
  openLoadouts(
    original,
    (v) => {
      if (original !== project) {
        return;
      }
      project.variants = v;
      delete project.lidarTrialId;
      commit();
      status('Loadouts updated. Undo restores the previous set.');
    },
    mods,
    view,
  );
}
on('raw', () => showData(project));
on('loadouts', () => manageLoadouts());
on('systemIndex', () => showSystems(''));
import { installKeys } from './keys';
installKeys(navigation);
import { installAssembly } from './assembly';
const assembly = installAssembly(
  () => project,
  () => droppedDesigns.map((d, i) => (i === activeDrop ? project : d.project)),
);
on('assembly', assembly.open);
import { openSystems } from './system-ui';
function showSystems(initialSystem?: string) {
  precision.stop();
  geometry.cancel();
  rememberDrop();
  openSystems(
    () => project,
    (p) => {
      project = p;
      commit();
      status('Systems updated. Undo restores the previous settings.');
    },
    initialSystem,
    () => navigation.go(lookup('addDish')),
  );
}
on('systems', () => showSystems());
import { installDocks } from './dock-ui';
const openDocks = installDocks(
  () => project,
  (p) => {
    project = p;
    if (!p.hull.weaponSlots.some((s) => s.id === selected)) {
      selected = '';
    }
    commit('mount');
    status('Flight deck updated. Undo restores the previous layout.');
  },
);
on('docks', () => {
  precision.stop();
  geometry.cancel();
  rememberDrop();
  openDocks();
});
import { installTabActions } from './tab-actions';
const tabs = installTabActions({
  tabs: droppedDesigns,
  busy: () => saveInFlight || exportBusy || batchInFlight || closeBusy,
  prepare() {
    precision.stop();
    gestures.finish();
    rememberDrop();
  },
  save: saveTab,
  combine(base, other) {
    assembly.combine(base.project, other.project);
  },
  close(d) {
    const index = droppedDesigns.indexOf(d);
    if (index < 0 || droppedDesigns.length < 2) {
      return;
    }
    rememberDrop();
    const active = droppedDesigns[activeDrop];
    droppedDesigns.splice(index, 1);
    if (active === d) {
      activateDocument(Math.min(index, droppedDesigns.length - 1));
    } else {
      activeDrop = droppedDesigns.indexOf(active);
      drawDropped();
    }
    persistWorkspace();
    document.querySelector<HTMLButtonElement>('#droppedDesigns .active')?.focus();
  },
});
import { installOrigin } from './origin';
on(
  'origin',
  installOrigin(
    () => project,
    (p) => {
      project.hull = p.hull;
      commit();
      status('Hull center updated. Undo to restore.');
    },
  ),
);
installReset(() => {
  gestures.finish();
  geometry.cancel();
  scrollState.reset();
  const persisted = inspector.reset();
  if (project) {
    restorePanels();
  }
  massMarker.reset();
  if (project) {
    sizeControl.reset();
  }
  set('outlineSnap', '0');
  $('outlineSnap').dispatchEvent(new Event('change'));
  guide.hide();
  document
    .querySelectorAll<HTMLDetailsElement>('#toolsPanel details,.file-menu')
    .forEach((section) => (section.open = false));
  const search = $<HTMLInputElement>('mountSearch');
  search.value = '';
  search.dispatchEvent(new Event('input'));
  document
    .querySelectorAll<HTMLInputElement>('#layerControls input[type=checkbox]')
    .forEach((layerInput) => (layerInput.checked = layerInput.defaultChecked));
  $('toolsPanel').scrollTop = $('inspector').scrollTop = $('mountList').scrollTop = 0;
  if (project) {
    $('fit').click();
  }
  return persisted;
});
function newDocument(p: Project, unsaved: boolean): DesignDocument {
  const owner = new DocumentSession();
  owner.load(unsaved);
  return {
    id: crypto.randomUUID(),
    project: p,
    dirty: owner.dirty,
    history: new History(p),
    session: owner,
    revisions: [owner.revision],
    selected: '',
    zoom: 1,
    tool: 'weapons',
    autoAttempted: false,
  };
}
function rememberDrop() {
  const d = droppedDesigns[activeDrop];
  if (!d || !project) {
    return;
  }
  Object.assign(d, {
    project,
    dirty: session.dirty,
    history,
    session,
    revisions: historyRevisions,
    selected,
    zoom,
    tool: val('editTool'),
  });
}
function snapshotWorkspace(): WorkspaceSnapshot {
  rememberDrop();
  return {
    format: 1,
    references: guide.save(),
    packageSettings: packageSettings(),
    active: activeDrop,
    documents: droppedDesigns.map((d) => ({
      id: d.id,
      project: copyProject(d.project),
      dirty: d.session.dirty,
      zoom: d.zoom,
      selected: d.selected,
      tool: d.tool,
      example: d.example === true,
      autoAttempted: d.autoAttempted,
    })),
  };
}
function persistWorkspace(): void {
  if (!workspaceReady || !window.desktop || activeDrop < 0) {
    return;
  }
  clearTimeout(recoveryTimer);
  recoveryTimer = undefined;
  recoveryWriter.enqueue(snapshotWorkspace());
}
document.addEventListener('package-settings-changed', () => scheduleRecovery());
function scheduleRecovery() {
  if (!workspaceReady) {
    return;
  }
  clearTimeout(recoveryTimer);
  indicator.pending();
  recoveryTimer = setTimeout(() => {
    recoveryTimer = undefined;
    try {
      persistWorkspace();
    } catch (error) {
      indicator.failed(error);
    }
  }, 350);
}
import { tabStrip } from './tab-strip';
const refreshTabs = tabStrip($('droppedDesigns'), droppedDesigns, openDropped, (event, doc) =>
  tabs.open(event, doc),
);
function drawDropped() {
  if (project) {
    studioUI.fileState(session.dirty);
  }
  $('droppedPanel').hidden = !droppedDesigns.length;
  refreshTabs(activeDrop);
}
import { HISTORY_LIMIT } from './history-storage';
import { TabContext } from './tab-context';
const contexts = new TabContext();
function leaveDocument() {
  gestures.finish();
  rememberDrop();
  const d = droppedDesigns[activeDrop];
  if (d) {
    contexts.save(d, geometry.pick(), precision.group());
  }
}
function activateDocument(index: number) {
  // Read the outgoing list position before any inspector or selection writes.
  filterChanged = scrollState.activate(droppedDesigns[index]);
  precision.resetGroup();
  precision.stop();
  inspector.center();
  const d = droppedDesigns[index];
  activeDrop = index;
  project = d.project;
  history = d.history;
  session = d.session;
  historyRevisions = d.revisions;
  selected = d.selected;
  zoom = d.zoom;
  dirty = session.dirty;
  set('editTool', d.tool);
  geometry?.reset();
  status('Editing ' + d.project.hull.hullName);
  const saved = contexts.take(d);
  if (saved) {
    geometry.resume(saved.selection);
    precision.resumeGroup(saved.members);
  }
  render();
}
function openDropped(index: number) {
  if (index === activeDrop) {
    return;
  }
  leaveDocument();
  activateDocument(index);
  void autoOutline();
}
function autoOutline(d = droppedDesigns[activeDrop]): Promise<void> {
  if (!d) {
    return Promise.resolve();
  }
  if (d.outlineTask) {
    return d.outlineTask;
  }
  return (d.outlineTask = generateAndApplyOutline(d));
}
async function generateAndApplyOutline(d: DesignDocument) {
  if (d.autoAttempted || d.project.hull.bounds.length) {
    return;
  }
  d.autoAttempted = true;
  const owner = d.session,
    ticket = owner.beginSave(),
    image = d.project.image;
  try {
    const generated = await outlineForProject(copyProject(d.project));
    // Do not overwrite manual geometry or edits made while image decoding was pending.
    if (
      !droppedDesigns.includes(d) ||
      owner.revision !== ticket.revision ||
      d.project.image !== image ||
      d.project.hull.bounds.length
    ) {
      return;
    }
    if (d === droppedDesigns[activeDrop]) {
      gestures.finish();
      if (owner.revision !== ticket.revision) {
        return;
      }
      project.hull.bounds = generated.bounds;
      project.omittedArrays = project.omittedArrays?.filter((k) => k !== 'bounds');
      commit();
    } else {
      d.project = copyProject(d.project);
      d.project.hull.bounds = generated.bounds;
      d.project.omittedArrays = d.project.omittedArrays?.filter((k) => k !== 'bounds');
      const keep = d.history.index + 1;
      d.history.push(d.project);
      d.revisions.length = keep;
      owner.change();
      d.revisions.push(owner.revision);
      if (d.revisions.length > HISTORY_LIMIT) {
        d.revisions.shift();
      }
      d.dirty = true;
      drawDropped();
      scheduleRecovery();
    }
    status(
      'Automatic ' +
        generated.result.method +
        ' outline added (' +
        generated.result.points.length +
        ' vertices). Manual editing and Undo remain available.' +
        (generated.result.reason ? ' ' + generated.result.reason : ''),
    );
  } catch (error) {
    status('Automatic outline skipped: ' + error);
    scheduleRecovery();
  }
}
async function restoreWorkspace() {
  try {
    const result = await window.desktop?.workspaceRead();
    if (result?.workspace) {
      const saved = result.workspace;
      restorePackageSettings(saved.packageSettings);
      for (const d of saved.documents) {
        const doc = newDocument(d.project, d.dirty);
        Object.assign(doc, {
          id: d.id,
          zoom: d.zoom,
          selected: d.selected,
          tool: d.tool,
          example: d.example === true,
          autoAttempted: d.autoAttempted,
        });
        droppedDesigns.push(doc);
      }
      guide.restore(saved.references);
      activateDocument(saved.active);
      workspaceReady = true;
      indicator.ready();
      status(
        'Restored ' +
          droppedDesigns.length +
          ' designs, including unsaved drafts. Undo starts fresh after reopening.' +
          (result.warning ? ' ' + result.warning : ''),
      );
      for (const d of droppedDesigns) {
        void autoOutline(d);
      }
      return;
    }
    await example();
    workspaceReady = true;
    if (result?.warning) {
      status(result.warning);
    }
    scheduleRecovery();
  } catch (error) {
    await example();
    workspaceReady = true;
    status('Workspace could not be restored: ' + error);
  }
}
let allowClose = false,
  closeBusy = false;
const closeDialog = $<HTMLDialogElement>('closeDialog');
window.desktop?.onPrepareClose(() => {
  if (closeBusy) {
    return;
  }
  if (closeDialog.open) {
    $('closeKeepEditing').focus();
    return;
  }
  if (!workspaceReady) {
    status('Workspace is still loading. Try closing again when loading finishes.');
    return;
  }
  gestures.finish();
  rememberDrop();
  const unsaved = droppedDesigns.filter((d) => d.session.dirty).length;
  $('closeDescription').textContent = unsaved
    ? `${unsaved} design${unsaved === 1 ? ' has' : 's have'} unsaved changes. Choose what to keep for next time.`
    : 'Choose whether to restore your open designs next time.';
  $('closeError').hidden = true;
  closeDialog.showModal();
  $('closeKeepEditing').focus();
});
function keepEditing() {
  if (!closeBusy) {
    closeDialog.close();
  }
}
$('closeKeepEditing').onclick = keepEditing;
closeDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  keepEditing();
});
async function finishClose(mode: 'recover' | 'discard') {
  if (closeBusy) {
    return;
  }
  if (saveInFlight || exportBusy || batchInFlight) {
    $('closeError').hidden = false;
    $('closeError').textContent = 'Wait for the current save or export to finish, then try again.';
    return;
  }
  closeBusy = true;
  for (const id of ['closeKeepEditing', 'closeRecover', 'closeAll']) {
    $<HTMLButtonElement>(id).disabled = true;
  }
  const wasReady = workspaceReady;
  try {
    gestures.finish();
    rememberDrop();
    if (mode === 'recover') {
      persistWorkspace();
      await recoveryWriter.flush();
    }
    // Block late debounced or decode-triggered recovery writes before clearing either copy.
    workspaceReady = false;
    clearTimeout(recoveryTimer);
    recoveryTimer = undefined;
    await drainForExit(recoveryWriter, mode);
    await window.desktop!.prepareExit(mode);
    allowClose = true;
    window.desktop!.closeReady();
  } catch (error) {
    workspaceReady = wasReady;
    allowClose = false;
    closeBusy = false;
    $('closeError').hidden = false;
    $('closeError').textContent = 'Could not close: ' + error + '. Your designs are still open.';
    for (const id of ['closeKeepEditing', 'closeRecover', 'closeAll']) {
      $<HTMLButtonElement>(id).disabled = false;
    }
  }
}
$('closeRecover').onclick = () => void finishClose('recover');
$('closeAll').onclick = () => void finishClose('discard');
async function dropPNGs(files: File[]) {
  try {
    gestures.finish();
    rememberDrop();
    const ticket = session.beginLoad();

    const bytes =
      droppedDesigns.reduce((sum, d) => sum + Math.floor((d.project.image.length * 3) / 4), 0) +
      files.reduce((sum, f) => sum + f.size, 0);

    if (bytes > DROP_BYTES) {
      throw Error('Dropped design shelf limit is 80 MB; save and reopen a fresh window.');
    }

    const batch = await preparePNGDrop(
      files,
      droppedDesigns.map((d) => d.project.hull.hullId),
      () => session.accepts(ticket),
    );

    if (!batch.length || !session.accepts(ticket)) {
      return;
    }

    if (activeDrop < 0 && !mayReplace()) {
      return;
    }

    if (!session.accepts(ticket)) {
      return;
    }

    const first = droppedDesigns.length;
    droppedDesigns.push(...batch.map((importedProject) => newDocument(importedProject, true)));
    openDropped(first);
    await Promise.all(droppedDesigns.slice(first).map((d) => autoOutline(d)));

    status(
      `${batch.length} PNG${batch.length === 1 ? '' : 's'} dropped. Select a design above; edits stay with each draft. Class suffixes set starting sizes.`,
    );
  } catch (error) {
    status(`Drop failed: ${error}`);
  }
}

const colors: Record<string, string> = {
  ENERGY: '#32b8f4',

  BALLISTIC: '#edb56b',

  MISSILE: '#ed7777',

  SYNERGY: '#be86dd',

  HYBRID: '#72d9b6',

  COMPOSITE: '#e3ba87',

  UNIVERSAL: '#e4d65b',

  SYSTEM: '#59ebd7',
  DECORATIVE: '#9babb3',

  BUILT_IN: '#c4c4c4',
};

let mountError = false;
function mountInvalid(message: string) {
  status(message);
  mountError = true;
}
function status(s: string) {
  mountError = false;

  $('status').textContent = s;
}

function current() {
  return project.hull.weaponSlots.find((s) => s.id === selected);
}

const topology = new WeakMap<Project, string>();
const mountChoices = new WeakMap<Project, string>();
function commit(structural?: string, replace?: Project) {
  if (structural) {
    precision.resetGroup();
  }

  const keep = history.index + 1;

  if (replace) {
    history.replaceTip(replace, project);
  } else {
    history.push(project);
  }
  if (structural) {
    topology.set(history.items[history.index], structural);
  }
  mountChoices.set(history.items[history.index], selected);

  session.change();

  if (replace) {
    historyRevisions[history.index] = session.revision;
  } else {
    historyRevisions.length = keep;
    historyRevisions.push(session.revision);
  }

  if (historyRevisions.length > HISTORY_LIMIT) {
    historyRevisions.shift();
  }

  dirty = session.dirty;

  render();
}

function el(
  tag: string,

  attrs: Record<string, unknown>,

  parent: Element = svg,
) {
  if (parent === svg && tag !== 'image') {
    return frame.element(tag, attrs);
  }
  if (parent !== svg && frame.parts) {
    return frame.parts.draw(tag, attrs);
  }
  const e = document.createElementNS(NS, tag);

  for (const [k, v] of Object.entries(attrs)) {
    e.setAttribute(k, String(v));
  }

  parent.append(e);

  return e;
}

function point(event: PointerEvent): Point {
  const matrix = svg.getScreenCTM();

  if (!matrix) {
    return [0, 0];
  }

  const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());

  return [p.x, p.y];
}

function polar(origin: Point, deg: number, r: number): Point {
  const rad = (deg * Math.PI) / 180;

  return [origin[0] - Math.sin(rad) * r, origin[1] - Math.cos(rad) * r];
}

import { canvasPan } from './pan';
const pan = canvasPan(svg, gestures, () => droppedDesigns[activeDrop] ?? session, frameCanvas, draw);
function frameCanvas() {
  const h = project.hull;

  const margin = 38;

  const w = (h.width + margin * 2) / zoom,
    ht = (h.height + margin * 2) / zoom;

  const dimensions = viewport.size(inspector.left, inspector.right);
  const box =
    inspector.right || inspector.left
      ? anchoredBox(dimensions.width, dimensions.height, w, ht, inspector.right, inspector.left)
      : { w, h: ht, shift: 0 };
  const offset = pan.center();
  const limitX = (h.width + w) * 0.46,
    limitY = (h.height + ht) * 0.46;
  offset.x = Math.min(limitX, Math.max(-limitX, offset.x));
  offset.y = Math.min(limitY, Math.max(-limitY, offset.y));
  write(
    svg,
    'viewBox',

    `${offset.x + h.width / 2 + box.shift - box.w / 2} ${offset.y + h.height / 2 - box.h / 2} ${box.w} ${box.h}`,
  );
  const grid = $('viewport').style;
  const scale = Math.min(dimensions.width / box.w, dimensions.height / box.h);
  grid.backgroundPosition = `${dimensions.width / 2 - (offset.x + box.shift) * scale}px ${dimensions.height / 2 - offset.y * scale}px`;
  grid.backgroundSize = `${28 * zoom}px ${28 * zoom}px`;
}

let artwork: SVGImageElement | undefined;
let source: string | undefined;
function draw() {
  previews.clear();
  if (!project) {
    return;
  }
  const h = project.hull;
  frameCanvas();
  // Resolve viewBox metrics before adding marker subtrees. Pointer coordinates
  // still use a live transform. Reuse only the immediately visible frame.
  viewport.read();
  const reset = artwork?.parentNode !== svg;
  frame.begin(reset, h.weaponSlots.length >= 96);
  if (!artwork || reset) {
    svg.replaceChildren();
    artwork = document.createElementNS(NS, 'image');
    artwork.setAttribute('preserveAspectRatio', 'none');
    svg.append(artwork);
    source = undefined;
  }
  // Keep the live image node. CanvasFrame reconciles old geometry by key.
  if (source !== project.image) {
    const sprite = pngReference(project.image);
    artwork.href.baseVal = sprite;
    source = sprite;
  }
  if (artwork.getAttribute('width') !== String(h.width)) {
    artwork.setAttribute('width', String(h.width));
  }
  if (artwork.getAttribute('height') !== String(h.height)) {
    artwork.setAttribute('height', String(h.height));
  }
  for (const overlay of guide.images(h)) {
    frame.element('image', overlay);
  }
  syncReferenceButton();

  el('line', {
    x1: h.center[0],

    y1: -20,

    x2: h.center[0],

    y2: h.height + 20,

    stroke: '#76968c',

    'stroke-width': 0.5,

    'stroke-dasharray': '3 4',

    'pointer-events': 'none',
  });

  const s = current();

  if (s && !isDish(project, s.id) && val('editTool') === 'weapons') {
    const p = toScreen(project, s.locations),
      r = 48;

    const a = polar(p, s.angle - s.arc / 2, r),
      b = polar(p, s.angle + s.arc / 2, r);

    if (s.arc >= 359.99) {
      el('circle', {
        cx: p[0],

        cy: p[1],

        r,

        fill: '#69b8e51a',

        stroke: '#69b8e5',

        'stroke-width': 0.7,

        'pointer-events': 'none',
      });
    } else {
      el('path', {
        d: `M ${p} L ${a} A ${r} ${r} 0 ${s.arc > 180 ? 1 : 0} 0 ${b} Z`,

        fill: '#69b8e51a',

        stroke: '#69b8e5',

        'stroke-width': 0.7,

        'pointer-events': 'none',
      });
    }

    for (const [kind, deg, col] of [
      ['aim', s.angle, '#65caff'],

      ['arc', s.angle + s.arc / 2, '#ffce70'],
    ] as const) {
      const q = polar(p, deg, r);

      el('line', {
        x1: p[0],

        y1: p[1],

        x2: q[0],

        y2: q[1],

        stroke: col,

        'stroke-width': 0.7,

        'pointer-events': 'none',
      });

      el('circle', {
        cx: q[0],

        cy: q[1],

        r: 3,

        fill: col,

        'data-handle': kind,

        class: 'arc-handle',
      });
    }
  }

  const labels = $<HTMLInputElement>('showLabels').checked;
  const build = h.weaponSlots.length >= 96 ? new MarkerBuild(frame) : undefined;
  for (const slot of h.weaponSlots) {
    // Validate the full slot once. A grouped mount shares one flat coordinate array.
    const positions = readHullLocation(slot.locations);
    for (let offset = 0; offset < positions.length; offset += 2) {
      const positionIndex = offset / 2;
      const [x, y] = hullToImage(h, positions, offset),
        r = slot.size === 'LARGE' ? 6 : slot.size === 'MEDIUM' ? 4.5 : 3;

      const key = JSON.stringify([positionIndex, slot.id]);
      const stamp = JSON.stringify([
        x,
        y,
        r,
        slot.angle,
        slot.type,
        slot.mount,
        isDish(project, slot.id),
        selected === slot.id,
        labels,
      ]);
      if (frame.marker(key, stamp)) {
        continue;
      }
      const tip = polar([x, y], slot.angle, r + (slot.type === 'SYSTEM' ? 7 : 3));
      const shape =
        build &&
        selected !== slot.id &&
        slot.type !== 'SYSTEM' &&
        !isDish(project, slot.id) &&
        frame.available(key)
          ? JSON.stringify([r, slot.angle, slot.type, slot.mount])
          : undefined;
      if (shape && build!.copy(shape, key, stamp, slot.id, positionIndex, x, y, r, tip)) {
        continue;
      }
      const g = frame.group(key, stamp, {
        'data-slot': slot.id,
        tabindex: 0,
        role: 'button',
        'aria-label':
          (isDish(project, slot.id)
            ? 'Select Lidar dish '
            : slot.type === 'SYSTEM'
              ? 'Select system emitter '
              : 'Select mount ') + slot.id,

        'data-position': positionIndex,

        class: isDish(project, slot.id)
          ? 'weapon-marker lidar-dish'
          : slot.type === 'SYSTEM'
            ? 'weapon-marker system-emitter'
            : 'weapon-marker',
      });

      el(
        slot.mount === 'HARDPOINT' ? 'rect' : 'circle',

        slot.mount === 'HARDPOINT'
          ? {
              x: x - r,

              y: y - r,

              width: r * 2,

              height: r * 2,

              rx: 1,

              fill: '#111c23',

              stroke: colors[slot.type] || '#aaa',

              'stroke-width': selected === slot.id ? 1.8 : 0.9,
            }
          : {
              cx: x,

              cy: y,

              r,

              fill: '#111c23',

              stroke: colors[slot.type] || '#aaa',

              'stroke-width': selected === slot.id ? 1.8 : 0.9,
            },

        g,
      );

      if (isDish(project, slot.id)) {
        el('circle', { cx: x, cy: y, r: 6, fill: '#142233', stroke: '#ffbe66', 'stroke-width': 1 }, g);
        el(
          'path',
          {
            d: 'M' + (x - 4) + ' ' + (y - 2) + ' q4 8 8 0 M' + x + ' ' + (y + 2) + ' v-6',
            fill: 'none',
            stroke: '#ffbe66',
            'stroke-width': 1.2,
          },
          g,
        );
      }
      if (slot.type === 'SYSTEM') {
        el(
          'rect',
          {
            x: x - 3.5,
            y: y - 3.5,
            width: 7,
            height: 7,
            fill: 'none',
            stroke: colors.SYSTEM,
            'stroke-width': 0.85,
            transform: 'rotate(45 ' + x + ' ' + y + ')',
          },
          g,
        );
      }

      el(
        'line',

        {
          x1: x,

          y1: y,

          x2: tip[0],

          y2: tip[1],

          stroke: colors[slot.type] || '#aaa',

          'stroke-width': 0.7,
        },

        g,
      );

      if (labels || slot.id === selected) {
        const t = el('text', { x: x + r + 2, y: y + 1.5 }, g);

        setCaption(t, slot.id);
      }

      mountGeometry.set(g, {
        x,
        y,
        r: slot.type === 'SYSTEM' || isDish(project, slot.id) ? 6 : r,
        id: slot.id,
      });
      frame.parts!.finish();
      frame.parts = undefined;
      if (shape) {
        build!.remember(shape, g);
      }
    }
  }

  geometry?.draw(frame);
  frame.finish(artwork);

  massMarker.draw();
  precision.draw();

  setCaption($('zoomLabel'), `${Math.round(zoom * 100)}%`);

  if ($<HTMLDialogElement>('comparisonDialog').open) {
    drawReferences(project);
  }
}

import { issueView } from './issue-view';
const refreshIssues = issueView($('checks'), (action) => navigation.go(action));
function render() {
  rememberDrop();
  drawDropped();
  scheduleRecovery();

  const h = project.hull;

  sizeControl.refresh();
  set('name', h.hullName);

  set('hullId', h.hullId);

  set('class', h.hullSize);

  set('spritePath', h.spriteName);

  const heading = h.weaponSlots.some((s) => isDish(project, s.id))
    ? 'Attachments'
    : h.weaponSlots.some((s) => s.type === 'SYSTEM')
      ? 'Mounts & emitters'
      : 'Weapon mounts';
  setCaption($('mountHeading'), heading);
  write($('mountList'), 'aria-label', heading);
  setCaption($('count'), String(h.weaponSlots.length));

  setCaption($('dimensions'), `${h.width.toFixed(0)} × ${h.height.toFixed(0)} units`);

  toolsPending = document.body.dataset.layout === 'focus';
  const choicesChanged = updateRows(h.weaponSlots, selected, project, toolsPending);

  studioUI.refresh(project, selected, session.dirty, choicesChanged || filterChanged);
  filterChanged = false;
  scrollState.restore();
  const s = current();

  const dish = !!s && isDish(project, s.id),
    sys = s?.type === 'SYSTEM';
  setCaption($('selectionKind'), dish ? 'Lidar dish' : sys ? 'System emitter' : 'Selected mount');
  setCaption($('pointIdLabel'), dish ? 'Dish ID' : sys ? 'Emitter ID' : 'Mount ID');
  setCaption($('sweepLabel'), dish ? 'Rotation arc °' : sys ? 'Emitter arc °' : 'Firing arc °');
  for (const field of ['slotCategory', 'slotMount', 'slotSize', 'angle', 'arc']) {
    setHidden($(field).closest('label')!, dish);
  }
  setHidden($('mountAngleHint'), dish);
  setHidden($('emitterNote'), !sys && !dish);
  if (dish) {
    $('emitterNote').textContent =
      dishSummary(project) +
      ' · The game rotates each dish automatically. Mirror for a pair. Choose Lidar Array in Systems.';
  }
  if (sys) {
    $('emitterNote').textContent =
      emitterIssue(project) ||
      geometrySummary(project) +
        ' · Set the origin and direction here. Choose the active ability in Systems.';
  }
  setHidden($('properties'), !s);

  setHidden($('empty'), !!s);
  setCaption(
    $('empty'),
    h.weaponSlots.length
      ? 'Select a mount in Edit tools or on the canvas.'
      : 'No mounts yet. Choose Add weapon mounts to place the first one.',
  );

  if (s) {
    for (const [id, value] of Object.entries({
      slotId: s.id,

      forward: s.locations[0],

      port: s.locations[1],

      slotCategory: s.type,

      slotSize: s.size,

      slotMount: s.mount,

      angle: s.angle,

      arc: s.arc,
    })) {
      set(id, value);
    }
  }

  geometry?.render();

  const checks = checkDesign(project);
  inspector.update(checks);

  checksPending = !!$('inspector').hidden;
  refreshIssues(checksPending ? undefined : checks.lines);

  setDisabled($<HTMLButtonElement>('undo'), history.index === 0);

  setDisabled($<HTMLButtonElement>('redo'), history.index === history.items.length - 1);

  draw();
}

function load(p: Project, unsaved = false, isExample = false) {
  leaveDocument();
  if (droppedDesigns.length >= 16) {
    throw Error('Workspace limit is 16 ships. Right-click a design to close it first.');
  }
  const doc = newDocument(p, unsaved);
  doc.example = isExample;
  droppedDesigns.push(doc);
  activateDocument(droppedDesigns.length - 1);
  status('Loaded ' + p.hull.hullName + ' · ' + p.hull.weaponSlots.length + ' mounts');
  // Activation renders and schedules recovery. Outline changes schedule their own write.
  void autoOutline();
}
function mayReplace() {
  gestures.finish();
  return true;
}

async function example() {
  try {
    if (project && !mayReplace()) {
      return;
    }

    const ticket = session.beginLoad();

    const hull = await (await fetch('assets/verdant.ship')).json();

    const blob = await (await fetch('assets/verdant.png')).blob();

    const p = fromShip(hull, await dataURL(blob));

    if (session.accepts(ticket)) {
      load(p, false, true);
    }
  } catch (e) {
    status(`Could not load example: ${e}`);
  }
}

function dataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();

    r.onload = () => resolve(String(r.result));

    r.onerror = () => reject(Error('Unable to read file'));

    r.readAsDataURL(blob);
  });
}

async function readFile(file: File | ReturnType<typeof pickerInput>) {
  try {
    if (!mayReplace()) {
      return;
    }

    const ticket = session.beginLoad();

    const originalImage = project.image;

    if (file.size > 40_000_000) {
      throw Error('File limit is 40 MB.');
    }

    if (file.name.toLowerCase().endsWith('.png')) {
      if (!(file instanceof Blob)) {
        throw Error('Expected PNG artwork.');
      }
      const data = await dataURL(file);

      const image = new Image();

      image.src = data;

      await image.decode();

      if (image.width > 16384 || image.height > 16384) {
        throw Error('Maximum image dimension is 16384 pixels.');
      }

      const id = file.name.replace(/\.png$/i, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'new_ship';

      if (!session.accepts(ticket)) {
        return;
      }

      load(
        fromShip(
          {
            hullId: id,

            hullName: 'New ship',

            hullSize: 'DESTROYER',

            style: 'HIGH_TECH',

            width: image.width,

            height: image.height,

            center: [image.width / 2, image.height / 2],

            spriteName: `graphics/ships/${id}.png`,

            collisionRadius: Math.min(image.width, image.height) / 2,

            shieldCenter: [0, 0],

            shieldRadius: Math.max(image.width, image.height) / 2,

            bounds: [],

            weaponSlots: [],

            engineSlots: [],
          },

          data,
        ),
        true,
      );

      status('PNG loaded. Place mounts; artwork should face upward.');
    } else if (file.name.toLowerCase().endsWith('.ship')) {
      const p = fromShip(JSON.parse(await file.text()), originalImage);

      const result = validate(p);

      if (result.errors.length) {
        throw Error(result.errors.join(' '));
      }

      if (session.accepts(ticket)) {
        load(p, true);

        status('Layout imported onto the current sprite.');
      }
    } else {
      const p = parseProject(await file.text());

      const img = new Image();

      img.src = p.image;

      await img.decode();

      if (session.accepts(ticket)) {
        load(p);
      }
    }
  } catch (e) {
    status(`Import failed: ${e}`);
  }
}

async function pick(accept: string) {
  if (window.desktop?.exploreRead) {
    try {
      const file = await window.desktop.exploreRead(accept);
      if (file) {
        await readFile(pickerInput(file));
        return;
      }
      if (file === null) {
        return;
      }
    } catch (error) {
      status(String(error));
      return;
    }
  }
  const input = $<HTMLInputElement>('fileInput');

  input.accept = accept;

  input.value = '';

  input.onchange = () => {
    const selectedFile = takeSelectedFile(input);
    if (selectedFile) {
      void readFile(selectedFile);
    }
  };

  input.click();
}

async function save(name: string, text: string, documentId?: number, asCopy = false) {
  if (window.desktop) {
    return window.desktop.save(name, text, documentId, asCopy);
  }

  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));

  const a = document.createElement('a');

  a.href = url;

  a.download = name;

  a.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return true;
}

function runFile(id: string, ids?: string[]) {
  if (batchInFlight || saveInFlight || exportBusy) {
    status('A file operation is already in progress.');
    return;
  }
  precision.stop();
  gestures.finish();
  rememberDrop();
  if (ids) {
    const subset = droppedDesigns.filter((d) => ids.includes(d.id));
    if (!ids.length || subset.length !== ids.length) {
      status('Selection changed. Choose projects again.');
      return;
    }
    return void batchAction(
      id === 'saveSelected' ? 'save' : id === 'exportPackage' ? 'package' : 'ship',
      subset,
    );
  }
  if (id === 'saveSelected' || id === 'reviewExport' || id === 'exportSelected') {
    studioUI.openReview(id);
    return;
  }
  if (id === 'exportAll' || id === 'exportShipsAll') {
    studioUI.openReview(id);
    return;
  }
  if (id === 'save' || id === 'saveAs') {
    return void saveTab(droppedDesigns[activeDrop], id === 'saveAs');
  }
  if (id === 'saveAll') {
    return void batchAction('save');
  }
  if (id === 'exportPackage' || id === 'export') {
    gestures.finish();
    const errors = validate(project).errors;
    if (errors.length) {
      status(errors.join(' '));
      return;
    }
    exportBusy = true;
    void (id === 'exportPackage' ? geometry.exportPackage() : exportLayout())
      .catch((error) => status(String(error)))
      .finally(() => {
        exportBusy = false;
      });
  }
}
let exportBusy = false;
for (const id of ['save', 'saveAs', 'saveSelected', 'saveAll', 'reviewExport']) {
  on(id, () => runFile(id));
}
async function saveTab(d: DesignDocument, asCopy = false): Promise<boolean> {
  if (!d || saveInFlight || exportBusy || batchInFlight || !droppedDesigns.includes(d)) {
    return false;
  }
  precision.stop();
  gestures.finish();
  rememberDrop();
  const button = $<HTMLButtonElement>('save');
  button.disabled = saveInFlight = true;
  try {
    const owner = d.session,
      ticket = owner.beginSave(),
      snapshot = copyProject(d.project);
    if (
      !(await save(
        snapshot.hull.hullId + '.shipwright.json',
        JSON.stringify(snapshot, null, 2),
        ticket.document,
        asCopy,
      ))
    ) {
      status('Save canceled.');
      return false;
    }
    if (!droppedDesigns.includes(d) || d.session !== owner || ticket.document !== owner.document) {
      return false;
    }
    owner.finishSave(ticket);
    d.example = false;
    d.dirty = owner.dirty;
    if (owner === session) {
      dirty = owner.dirty;
    }
    rememberDrop();
    drawDropped();
    scheduleRecovery();
    const message = owner.dirty
      ? 'Saved earlier revision; current edits remain unsaved.'
      : 'Project saved with embedded sprite.';
    status(owner === session ? message : snapshot.hull.hullName + ' · ' + message);
    return !owner.dirty;
  } catch (e) {
    status(String(e));
    return false;
  } finally {
    button.disabled = saveInFlight = false;
  }
}

let batchInFlight = false;
async function batchAction(mode: 'save' | 'ship' | 'package', docs = droppedDesigns.slice()) {
  if (batchInFlight) {
    return;
  }
  if (!window.desktop) {
    status('Batch actions require the desktop app.');
    return;
  }
  batchInFlight = true;
  try {
    await Promise.all(docs.map((d) => autoOutline(d)));
    if (docs.some((d) => !droppedDesigns.includes(d))) {
      throw Error('Document closed. Choose again.');
    }
    rememberDrop();
    precision.stop();
    const entries = docs.map((d) => ({
      d,
      ticket: d.session.beginSave(),
      project: copyProject(d.project),
    }));
    for (const entry of entries) {
      const errors = validate(entry.project).errors;
      if (errors.length) {
        throw Error(entry.project.hull.hullName + ': ' + errors.join(' '));
      }
    }
    const metadata =
      mode === 'package'
        ? await choosePackageMetadata('Shipwright design pack', true, undefined, entries.length)
        : undefined;
    if (metadata === false) {
      status('Package export canceled.');
      return;
    }
    const payload = [];
    for (const entry of entries) {
      payload.push({
        id: entry.d.id,
        project: entry.project,
        ...(mode === 'package' ? { preview: await previewPNG(entry.project) } : {}),
      });
    }
    const result = await window.desktop.batch(payload, mode, metadata);
    if (!result) {
      status('Batch cancelled; nothing marked saved.');
      return;
    }
    if (mode === 'save') {
      for (const r of result.results) {
        if (r.ok) {
          const entry = entries.find((e) => e.d.id === r.id);
          if (
            !entry ||
            !droppedDesigns.includes(entry.d) ||
            entry.d.session.document !== entry.ticket.document
          ) {
            continue;
          }
          entry.d.session.finishSave(entry.ticket);
          entry.d.example = false;
          entry.d.dirty = entry.d.session.dirty;
        }
      }
    }
    dirty = session.dirty;
    rememberDrop();
    drawDropped();
    scheduleRecovery();
    const skipped = result.results.filter((r) => r.skipped).length;
    const failed = result.results.filter((r) => !r.ok && !r.skipped);
    $('batchReport').hidden = false;
    $('batchReport').textContent =
      result.results.filter((r) => r.ok).length +
      ' ' +
      (mode === 'save' ? 'saved' : mode === 'package' ? 'ships combined into one package' : 'exported') +
      ', ' +
      (skipped ? skipped + ' skipped, ' : '') +
      failed.length +
      ' failed. ' +
      result.directory +
      (failed.length ? ' — ' + failed.map((r) => r.hullId + ': ' + r.error).join('; ') : '');
    status($('batchReport').textContent!);
  } catch (error) {
    status('Batch failed: ' + error);
  } finally {
    batchInFlight = false;
  }
}
async function exportLayout() {
  const hull = toShip(project);

  await save(`${hull.hullId}.ship`, JSON.stringify(hull, null, 2))
    .then((ok) => {
      if (ok) {
        status('Layout exported. Keep the PNG at the specified sprite path.');
      }
    })

    .catch((e) => status(String(e)));
}

on('example', () => void example());

on('imageOpen', () => pick('.png'));

on('projectOpen', () => pick('.json'));

on('importShip', () => pick('.ship'));

for (const id of ['category', 'slotCategory']) {
  for (const c of categories) {
    const o = document.createElement('option');

    o.value = c;

    o.textContent = c;

    $(id).append(o);
  }
}

for (const [id, key] of [
  ['name', 'hullName'],

  ['hullId', 'hullId'],

  ['class', 'hullSize'],

  ['spritePath', 'spriteName'],
]) {
  $(id).addEventListener('change', () => {
    const value = val(id);

    gestures.finish();

    if (id === 'class' && project.statistics) {
      set('class', project.hull.hullSize);
      if (classes.includes(value as Size)) {
        showStatistics(value as Size);
      } else {
        status('A configured standalone hull cannot switch to a fighter. Use a separate wing project.');
      }
      return;
    }
    project.hull[key] = value;

    commit();
  });
}

for (const id of [
  'slotId',
  'forward',
  'port',
  'slotCategory',
  'slotSize',
  'slotMount',
  'angle',
  'arc',
]) {
  $(id).addEventListener('change', () => {
    const s = current();

    if (!s) {
      return;
    }

    const idValue = val('slotId');

    if (!idValue || project.hull.weaponSlots.some((x) => x !== s && x.id === idValue)) {
      mountInvalid('Choose a unique, nonempty mount ID.');

      render();

      return;
    }

    const numbers = ['forward', 'port', 'angle', 'arc'].map((x) => Number(val(x)));

    if (!numbers.every(Number.isFinite) || numbers[3] < 0 || numbers[3] > 360) {
      mountInvalid('Use finite numbers and an arc between 0 and 360.');

      render();

      return;
    }

    const properties = {
      id: idValue,

      locations: moveSlot(s.locations, [numbers[0], numbers[1]]),

      angle: numbers[2],

      arc: numbers[3],

      type: val('slotCategory'),

      size: val('slotSize'),

      mount: val('slotMount'),
    };

    gestures.finish();

    rebind(project, s.id, idValue);
    moveBinding(project, s.id, idValue);
    if (project.lidarTrialId === s.id) {
      project.lidarTrialId = idValue;
    }
    Object.assign(s, properties);
    if (mountError) {
      status('Updated ' + idValue);
    }

    selected = s.id;

    commit();
  });
}

on('resize', () => {
  const factor = sizeControl.refresh();
  if (factor === undefined || factor === 1) {
    return;
  }
  resize(project, factor);
  sizeControl.reset();
  commit();

  status('Scaled hull, mounts, engines, shield and outline together.');
});

function placeMount(location: Point, emitter: boolean | 'dish' = false) {
  if (emitter === 'dish') {
    selected = addDish(project, location).id;
    commit();
    return;
  }
  const s: Slot = emitter
    ? makeEmitter(project, location)
    : {
        id: nextId(project),

        locations: location,

        type: val('category'),

        size: val('size'),

        mount: val('mount'),

        angle: 0,

        arc: val('mount') === 'HARDPOINT' ? 10 : 240,
      };

  project.hull.weaponSlots.push(s);

  if (!emitter && $<HTMLInputElement>('symmetric').checked && Math.abs(location[1]) > 0.1) {
    project.hull.weaponSlots.push(mirror(project, s));
  }

  selected = s.id;

  commit();
}

on('mirror', () => {
  const s = current();

  if (s) {
    const m = mirror(project, s);

    moveBinding(project, s.id, m.id, true);
    project.hull.weaponSlots.push(m);

    selected = m.id;

    commit();
  }
});

on('delete', () => {
  rebind(project, selected);
  moveBinding(project, selected);
  project.hull.weaponSlots = project.hull.weaponSlots.filter((x) => x.id !== selected);

  selected = '';

  commit();
});

function undo() {
  precision.stop();
  geometry.cancel();

  gestures.finish();

  const crossing = history.items[history.index];
  const p = history.undo();

  if (p) {
    project = p;

    session.restore(historyRevisions[history.index]);

    dirty = session.dirty;

    if (!current()) {
      selected = mountChoices.get(history.items[history.index]) ?? '';
    }
    if (!current()) {
      selected = '';
    }
    geometry.reset(true, topology.get(crossing));
    if (topology.has(crossing)) {
      precision.resetGroup();
    }
    status('Edit undone.');
    render();
  }
}

function redo() {
  precision.stop();
  geometry.cancel();

  gestures.finish();

  const p = history.redo();
  const crossing = history.items[history.index];

  if (p) {
    project = p;

    session.restore(historyRevisions[history.index]);

    dirty = session.dirty;

    if (!current()) {
      selected = mountChoices.get(history.items[history.index]) ?? '';
    }
    if (!current()) {
      selected = '';
    }
    geometry.reset(true, topology.get(crossing));
    if (topology.has(crossing)) {
      precision.resetGroup();
    }
    status('Edit redone.');
    render();
  }
}

on('undo', undo);

on('redo', redo);

on('zoomIn', () => {
  zoom = Math.min(8, zoom * 1.25);
  scheduleRecovery();

  draw();
});

on('zoomOut', () => {
  zoom = Math.max(0.25, zoom / 1.25);
  scheduleRecovery();

  draw();
});

on('fit', () => {
  pan.reset();
  inspector.center();

  zoom = 1;
  scheduleRecovery();

  draw();
});

for (const id of ['showBounds', 'showShield', 'showLabels']) {
  $(id).addEventListener('change', draw);
}

let drag: {
  kind: string;

  id: string;

  start: Point;

  original: Locations;

  before: Project;

  moved: boolean;
} | null = null;

svg.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) {
    return;
  }

  gestures.cancel();

  session.generation++;

  const target = inputTarget(e);

  const handle = target.closest('[data-handle]')?.getAttribute('data-handle');

  const slotId = target.closest('[data-slot]')?.getAttribute('data-slot');

  if (handle && current()) {
    drag = {
      kind: handle,

      id: selected,

      start: point(e),

      original: clone(current()!.locations),

      before: copyProject(project),

      moved: false,
    };

    gestures.begin(e.pointerId, endWeapon);

    return;
  }

  if (slotId) {
    selected = slotId;
    mountChoices.set(history.items[history.index], slotId);

    render();

    drag = {
      kind: 'move',

      id: slotId,

      start: point(e),

      original: clone(current()!.locations),

      before: copyProject(project),

      moved: false,
    };

    gestures.begin(e.pointerId, endWeapon);

    return;
  }

  if (geometry.armed()) {
    geometry.place(toGame(project, point(e)).map((x) => Math.round(x * 10) / 10) as Point);
  } else {
    selected = '';

    render();
  }
});

svg.addEventListener('pointermove', (e) => {
  if (!drag || !gestures.owns(e.pointerId)) {
    return;
  }

  const s = project.hull.weaponSlots.find((x) => x.id === drag!.id);

  if (!s) {
    return;
  }

  const q = point(e);

  drag.moved = true;

  if (drag.kind === 'move') {
    const origin = toScreen(project, drag.original);

    s.locations = moveSlot(
      drag.original,

      toGame(project, [origin[0] + q[0] - drag.start[0], origin[1] + q[1] - drag.start[1]]).map(
        (x) => Math.round(x * 10) / 10,
      ) as Point,
    );
  } else {
    const p = toScreen(project, s.locations);

    const angle = (Math.atan2(p[0] - q[0], p[1] - q[1]) * 180) / Math.PI;

    if (drag.kind === 'aim') {
      s.angle = Math.round(angle);
    } else {
      s.arc = Math.min(
        360,

        Math.round(2 * Math.abs(((angle - s.angle + 540) % 360) - 180)),
      );
    }
  }

  previews.schedule();
});

function endWeapon(cancel: boolean) {
  const saved = drag;

  drag = null;

  if (!saved) {
    return;
  }

  if (cancel) {
    project = saved.before;

    render();
  } else if (saved.moved) {
    commit();
  } else {
    render();
  }
}

svg.addEventListener(
  'wheel',

  (e) => {
    e.preventDefault();

    if (gestures.busy || !project) {
      return;
    }
    const nextZoom = Math.max(0.25, Math.min(8, zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
    if (nextZoom === zoom) {
      return;
    }
    pan.anchor(new DOMPoint(e.clientX, e.clientY), zoom / nextZoom, project.hull);
    zoom = nextZoom;
    scheduleRecovery();

    draw();
  },

  { passive: false },
);

window.addEventListener('keydown', (e) => {
  if (
    !e.defaultPrevented &&
    e.ctrlKey &&
    !e.altKey &&
    !document.querySelector('dialog[open]') &&
    !(e.target instanceof Element && e.target.matches('input,textarea,select,[contenteditable]'))
  ) {
    const key = e.key.toLowerCase();
    if (key === 's' || key === 'e') {
      e.preventDefault();
      if (!e.repeat) {
        runFile(key === 'e' ? 'reviewExport' : e.shiftKey ? 'saveAs' : 'save');
      }
      return;
    }
  }
  if (document.querySelector('dialog[open]')) {
    return;
  }

  if (e.target instanceof Element && e.target.matches('input,select,textarea')) {
    return;
  }

  if (e.ctrlKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();

    if (e.shiftKey) {
      redo();
    } else {
      undo();
    }
  }

  if (e.ctrlKey && e.key.toLowerCase() === 'y') {
    e.preventDefault();

    redo();
  }
});

window.addEventListener('beforeunload', (e) => {
  if (allowClose) {
    return;
  }

  gestures.finish();

  rememberDrop();

  if (dirty || droppedDesigns.some((d) => d.dirty)) {
    e.preventDefault();

    e.returnValue = '';
  }
});

window.addEventListener('dragover', (event) => {
  event.preventDefault();
  if (event.dataTransfer?.types.includes('Files')) {
    event.dataTransfer.dropEffect = 'copy';
    document.body.classList.add('file-drag');
  }
});

window.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) {
    document.body.classList.remove('file-drag');
  }
});

window.addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.classList.remove('file-drag');
  const files = Array.from(event.dataTransfer?.files || []);

  if (!files.length) {
    return;
  }

  if (files.every((f) => f.name.toLowerCase().endsWith('.png'))) {
    void dropPNGs(files);
  } else if (files.length === 1 && /\.(ship|json)$/i.test(files[0].name)) {
    void readFile(files[0]);
  } else {
    status('Drop failed: drop a PNG batch, or one .ship / .shipwright.json file.');
  }
});

void restoreWorkspace();

const canvasResize = new ResizeObserver(() => {
  viewport.invalidate();
  if (!project) {
    return;
  }
  frameCanvas();
  massMarker.draw();
  precision.rescale();
});
canvasResize.observe(svg);
canvasResize.observe($('viewport'));
window.addEventListener('resize', () => viewport.invalidate());

void loadReference()
  .then(() => {
    if (project) {
      draw();
    }
  })

  .catch(() => status('Class references unavailable; ship editing is unaffected.'));

on('compareScale', async () => {
  await refreshReferenceSprites();
  drawReferences(project);

  const dialog = $<HTMLDialogElement>('comparisonDialog');
  if (!dialog.open) {
    dialog.showModal();
  }
});

$('comparisonDialog').addEventListener('close', () => {
  if (!$<HTMLDialogElement>('comparisonDialog').open) {
    $('scaleReferences').replaceChildren();
  }
});
on('closeComparison', () => $<HTMLDialogElement>('comparisonDialog').close());

$('referenceClass').addEventListener('change', () => drawReferences(project));

const geometry = installGeometry({
  clearGroup: () => {
    precision.resetGroup();
    draw();
  },
  historyKey: () => history.items[history.index],
  chooseTool: navigation.tool,
  reveal: inspector.reveal,
  revealTools: inspector.revealTools,
  mount: () => current()?.id ?? '',
  selectMount,
  placeMount,
  revision: () => session.revision,
  document: () => session,

  svg,

  gestures,

  get: () => project,

  set: (p) => {
    project = p;
  },

  commit,

  draw,
  preview: previews.schedule,

  render,

  status,

  save,

  invalidate: () => {
    session.generation++;
  },
});

const settings = installSettings(() => precision.returnToCanvas());
const precision = installPrecision(
  {
    step: settings.movementStep,
    svg,
    status,
    gestures,
    armed: () => !!geometry.armed(),
    busy: () => gestures.busy,
    clearPick: () => {
      geometry.cancel();
      if (val('editTool') === 'weapons') {
        selectMount('');
      } else {
        geometry.pickMarker(null);
      }
    },
    preview: (fn) => {
      const original = project;
      try {
        if (fn) {
          project = { ...original, hull: clone(original.hull) };
          fn(project);
        }
        draw();
      } finally {
        project = original;
      }
    },
    current: () =>
      val('editTool') === 'weapons'
        ? current()
          ? { kind: 'mount', id: selected }
          : null
        : geometry.pick(),
    choose: (s) => {
      geometry.cancel();
      if (s.kind === 'mount') {
        selectMount(s.id);
      } else {
        geometry.pickMarker(s);
      }
    },
    tip: () => history.items[history.index],
    edit: (fn, replace) => geometry.perform(fn, undefined, replace),
  },
  viewport,
);
installShipLibrary({
  mayReplace,

  begin: () => session.beginLoad(),

  accepts: (t) => session.accepts(t),

  open: (p) => {
    load(p, true);

    status(`Opened editable copy: ${p.hull.hullName}. Save your project to keep edits.`);
  },
});

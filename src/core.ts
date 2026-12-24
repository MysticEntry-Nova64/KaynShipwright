import { pngReference } from './png-reference.ts';
import { projectEnvelope, hullMetadataErrors } from './project-input.ts';
import { validSpritePath } from './sprite-path.ts';
import {
  hullToImage,
  isHullLocation,
  imageToHull,
  finitePairs,
  readHullLocation,
  readImagePoint,
} from './coordinate-spaces.ts';
import { shieldIssue } from './shield-mods.ts';
import { shape, type Variants } from './loadouts.ts';
export { supportedMods } from './hullmods.ts';
export { equipment } from './equipment.ts';
export { variantPlan } from './loadouts.ts';
import { dishId, isDish } from './attachments.ts';
export { attachmentIssue, dishes, trialMounts } from './attachments.ts';
import { nextEmitterId } from './emitters.ts';
export { emitterIssue, emitters } from './emitters.ts';
import { outlineErrors } from './geometry.ts';
export type Point = [number, number];
export type Locations = [number, number, ...number[]];
export interface Slot {
  id: string;
  locations: Locations;
  type: string;
  size: string;
  mount: string;
  angle: number;
  arc: number;
  [key: string]: unknown;
}
export interface EngineSlot {
  location: Point;
  angle: number;
  width: number;
  length: number;
  contrailSize?: number;
  style?: string;
  [extension: string]: unknown;
}
export interface Hull {
  hullId: string;
  hullName: string;
  hullSize: string;
  width: number;
  height: number;
  center: Point;
  spriteName: string;
  weaponSlots: Slot[];
  builtInWeapons?: Record<string, string>;
  builtInWings?: string[];
  engineSlots: EngineSlot[];
  bounds: number[];
  shieldCenter: Point;
  shieldRadius: number;
  collisionRadius: number;
  [extension: string]: unknown;
}
import { defenseError, type Defense } from './defense.ts';
import { deckError } from './docks.ts';
import { systemError, type SystemId, type Special } from './systems.ts';
export { systems, specials, cloakHint, systemFields, readSystems } from './systems.ts';
import { statsError, limitFor, type Profile } from './statistics.ts';
export { exportStats, sizeOf, rank, costFor } from './statistics.ts';
export interface Project {
  statistics?: Profile;
  unmappedSystems?: string[];
  systemId?: SystemId;
  lidarTrialId?: string;
  variants?: Variants;
  specialDefense?: Special;
  flightDeck?: import('./wings.ts').Deck;
  defense?: Defense;
  version: 1;
  image: string;
  hull: Hull;
  omittedArrays?: ('weaponSlots' | 'engineSlots' | 'bounds')[];
}
export const categories = [
  'ENERGY',
  'BALLISTIC',
  'MISSILE',
  'SYNERGY',
  'HYBRID',
  'COMPOSITE',
  'UNIVERSAL',
  'DECORATIVE',
  'BUILT_IN',
  'SYSTEM',
  'LAUNCH_BAY',
  'STATION_MODULE',
];
export const sizes = ['SMALL', 'MEDIUM', 'LARGE'];
export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
export function fromShip(hull: Hull, image: string): Project {
  assertFiniteJson(hull);
  const copy = clone(hull);
  const omittedArrays = (['weaponSlots', 'engineSlots', 'bounds'] as const).filter(
    (key) => copy[key] === undefined,
  );
  for (const key of omittedArrays) {
    copy[key] = [];
  }
  return {
    version: 1,
    image,
    hull: copy,
    ...(omittedArrays.length ? { omittedArrays } : {}),
  };
}
// Legacy project slots can contain multiple coordinate pairs. Read the first pair in place.
export function toScreen({ hull }: Pick<Project, 'hull'>, location: readonly number[]) {
  return hullToImage(hull, readHullLocation(location));
}
export function toGame({ hull }: Pick<Project, 'hull'>, imagePosition: Point) {
  return imageToHull(hull, readImagePoint(imagePosition));
}
export function nextId(p: Project) {
  let n = 1;
  while (p.hull.weaponSlots.some((s) => s.id === `W${String(n).padStart(3, '0')}`)) {
    n++;
  }
  return `W${String(n).padStart(3, '0')}`;
}
export function mirror(project: Project, slot: Slot): Slot {
  return {
    ...clone(slot),
    id: isDish(project, slot.id)
      ? dishId(project)
      : slot.type === 'SYSTEM'
        ? nextEmitterId(project)
        : nextId(project),
    locations: slot.locations.map((n, i) => (i % 2 ? -n : n)) as Locations,
    angle: -slot.angle,
  };
}
export function slotPoints(locations: Locations): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < locations.length; i += 2) {
    points.push([locations[i], locations[i + 1]]);
  }
  return points;
}
export function moveSlot(locations: Locations, anchor: Point): Locations {
  const delta = [anchor[0] - locations[0], anchor[1] - locations[1]];
  const moved = locations.map((n, i) => n + delta[i % 2]) as Locations;
  if (!moved.every(Number.isFinite)) {
    throw Error('Slot movement exceeds finite coordinate range.');
  }
  return moved;
}
const point = (value: unknown): value is Point => finitePairs(value, 2, 2);
export function assertFiniteJson(value: unknown): void {
  const pending: unknown[] = [value];
  const seen = new WeakSet<object>();
  while (pending.length) {
    const item = pending.pop();
    if (typeof item === 'number' && !Number.isFinite(item)) {
      throw Error('JSON contains a nonfinite number; refusing lossy serialization.');
    }
    if (item && typeof item === 'object' && !seen.has(item)) {
      seen.add(item);
      for (const childValue of Object.values(item)) {
        pending.push(childValue);
      }
    }
  }
}
export type IssueTarget =
  { field: 'hullId' | 'class' | 'spritePath' } | { objectId: string } | { engineIndex: number };
type LocateIssue = (kind: 'error' | 'warning', index: number, target: IssueTarget) => void;
function validateMounts(hull: Hull, errors: string[], warnings: string[], locate?: LocateIssue) {
  const mountIds = new Set<string>();
  const validCenter = point(hull.center);
  for (const mount of hull.weaponSlots) {
    if (!mount || typeof mount !== 'object') {
      errors.push('Invalid mount.');
      continue;
    }
    if (typeof mount.id !== 'string' || !mount.id || mountIds.has(mount.id)) {
      errors.push('Mount IDs must be nonempty and unique.');
    }
    if (typeof mount.id !== 'string') {
      continue;
    }
    mountIds.add(mount.id);
    const positions = mount.locations;
    const validPositions = isHullLocation(positions);
    if (
      !validPositions ||
      !Number.isFinite(mount.angle) ||
      !Number.isFinite(mount.arc) ||
      mount.arc < 0 ||
      mount.arc > 360
    ) {
      errors.push(`${mount.id}: invalid coordinates, angle or arc.`);
    }
    if (
      !categories.includes(mount.type) ||
      !sizes.includes(mount.size) ||
      !['TURRET', 'HARDPOINT', 'HIDDEN'].includes(mount.mount)
    ) {
      errors.push(`${mount.id}: invalid mount type or size.`);
    }
    if (validPositions && validCenter) {
      for (let offset = 0; offset < positions.length; offset += 2) {
        const [imageX, imageY] = hullToImage(hull, positions, offset);
        if (!Number.isFinite(imageX) || !Number.isFinite(imageY)) {
          errors.push(`${mount.id}: screen coordinates overflow.`);
        } else if (imageX < 0 || imageY < 0 || imageX > hull.width || imageY > hull.height) {
          locate?.('warning', warnings.length, { objectId: mount.id });
          warnings.push(`${mount.id} is outside the sprite rectangle.`);
        }
      }
    }
  }
}
export function validate(candidate: unknown, locate?: LocateIssue) {
  const errors: string[] = [],
    warnings: string[] = [];
  try {
    assertFiniteJson(candidate);
  } catch (error) {
    return { errors: [String(error)], warnings };
  }
  if (!projectEnvelope(candidate)) {
    return { errors: ['Unsupported or missing project version/hull.'], warnings };
  }
  // Existing validators inspect this untrusted shape before parseProject returns it.
  const project = candidate as Project;
  const h = project?.hull;
  const systemIssue =
    statsError(project) ||
    shape(project?.variants, project?.statistics ? limitFor(project) : 30) ||
    systemError(project);
  if (systemIssue) {
    errors.push(systemIssue);
  } else if (project?.hull && project?.variants) {
    const stale = shieldIssue(project, project.variants);
    if (stale) {
      warnings.push('Review Loadouts before assembly export · ' + stale);
    }
  }
  const deckIssue = deckError(project?.flightDeck, h?.builtInWings);
  if (deckIssue) {
    errors.push(deckIssue);
  }
  const defenseIssue = defenseError(project?.defense, h?.shieldRadius);
  if (defenseIssue) {
    errors.push(defenseIssue);
  }
  if (
    project?.omittedArrays !== undefined &&
    (!Array.isArray(project.omittedArrays) ||
      project.omittedArrays.some(
        (key: unknown) => !['weaponSlots', 'engineSlots', 'bounds'].includes(key as string),
      ))
  ) {
    errors.push('Invalid omitted-array provenance.');
  }
  hullMetadataErrors(candidate.hull, errors);
  if (typeof project.image !== 'string' || !project.image.startsWith('data:image/png;base64,')) {
    errors.push('A PNG sprite is required.');
  }
  if (typeof h.hullId !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(h.hullId)) {
    locate?.('error', errors.length, { field: 'hullId' });
    errors.push('Hull ID must use letters, numbers, underscores or dashes.');
  }
  if (!['FRIGATE', 'DESTROYER', 'CRUISER', 'CAPITAL_SHIP', 'FIGHTER'].includes(h.hullSize)) {
    locate?.('error', errors.length, { field: 'class' });
    errors.push('Invalid hull class.');
  }
  if (
    ![h.width, h.height].every((n: number) => Number.isFinite(n) && n > 0 && n <= 16384) ||
    !point(h.center)
  ) {
    errors.push('Invalid hull dimensions or centre.');
  }
  if (!validSpritePath(h.spriteName)) {
    locate?.('error', errors.length, { field: 'spritePath' });
    errors.push('Sprite path must be a safe relative graphics/*.png path.');
  }
  if (!Array.isArray(h.weaponSlots) || h.weaponSlots.length > 8192) {
    return { errors: [...errors, 'Missing weapon slots.'], warnings };
  }
  validateMounts(h, errors, warnings, locate);
  if (
    !point(h.shieldCenter) ||
    !Number.isFinite(h.shieldRadius) ||
    h.shieldRadius < 0 ||
    !Number.isFinite(h.collisionRadius) ||
    h.collisionRadius < 0
  ) {
    errors.push('Invalid shield or collision geometry.');
  }
  if (!finitePairs(h.bounds, 0)) {
    errors.push('bounds: expected finite coordinate pairs.');
  } else {
    errors.push(...outlineErrors(h.bounds));
  }
  validateEngines(h.engineSlots, errors, warnings, locate);
  return { errors, warnings };
}
export function toShip(project: Project): Hull {
  const validation = validate(project);
  if (validation.errors.length) {
    throw Error(validation.errors.join('\n'));
  }
  const hull = clone(project.hull);
  for (const key of project.omittedArrays || []) {
    if (hull[key].length === 0) {
      Reflect.deleteProperty(hull, key);
    }
  }
  return hull;
}
export function parseProject(text: string): Project {
  const p: unknown = JSON.parse(text);
  assertProject(p);
  return p;
}
export function assertProject(candidate: unknown): asserts candidate is Project {
  const { errors } = validate(candidate);
  if (errors.length) {
    throw Error(errors.join('\n'));
  }
  pngReference(projectEnvelope(candidate) ? candidate.image : undefined);
}
function scaleCandidate(p: Project, f: number) {
  if (!Number.isFinite(f) || f <= 0) {
    throw Error('Scale must be positive.');
  }
  const h = p.hull;
  h.width *= f;
  h.height *= f;
  h.center = h.center.map((n) => n * f) as Point;
  h.shieldCenter = h.shieldCenter.map((n) => n * f) as Point;
  h.shieldRadius *= f;
  h.collisionRadius *= f;
  h.bounds = h.bounds.map((n) => n * f);
  for (const s of h.weaponSlots) {
    s.locations = s.locations.map((n) => n * f) as Locations;
  }
  for (const e of h.engineSlots) {
    e.location = [e.location[0] * f, e.location[1] * f];
    for (const k of ['width', 'length', 'contrailSize']) {
      if (typeof e[k] === 'number') {
        e[k] *= f;
      }
    }
  }
}
export function resize(project: Project, scaleFactor: number) {
  const sourceErrors = validate(project).errors;
  if (sourceErrors.length) {
    throw Error(sourceErrors.join('\n'));
  }
  const candidate = clone(project);
  scaleCandidate(candidate, scaleFactor);
  const errors = validate(candidate).errors;
  if (errors.length) {
    throw Error(errors.join('\n'));
  }
  Object.assign(project, candidate);
}
export function copyProject(project: Project): Project {
  // Immutable image strings are shared; editing history only copies layout data.
  return { ...clone({ ...project, image: '' }), image: project.image };
}
import { archive, HISTORY_LIMIT } from './history-storage.ts';
export class History {
  items: Project[];
  index = 0;
  constructor(p: Project) {
    this.items = [archive(p)];
  }
  // Only continue the exact edit at the end of the current branch.
  replaceTip(expected: Project, p: Project) {
    if (
      this.index === 0 ||
      this.index !== this.items.length - 1 ||
      this.items[this.index] !== expected
    ) {
      throw Error('Movement interrupted by a history change.');
    }
    this.items[this.index] = archive(p, expected);
  }
  push(p: Project) {
    // Build first. A failed snapshot must leave the entire redo branch reachable.
    const next = archive(p, this.items[this.index]);
    this.items.length = this.index + 1;
    this.items.push(next);
    if (this.items.length > HISTORY_LIMIT) {
      this.items.shift();
    }
    this.index = this.items.length - 1;
  }
  undo() {
    return this.index > 0 ? copyProject(this.items[--this.index]) : null;
  }
  redo() {
    return this.index < this.items.length - 1 ? copyProject(this.items[++this.index]) : null;
  }
}
export { defenseError };

export { flightExport } from './wings.ts';

export { outlineErrors };

export { cargoPlan, storagePlan } from './section-cargo.ts';

export { durability, sectionFlux } from './durability.ts';
export { parentPlan } from './contribution.ts';
export { sectionLimit } from './components.ts';

function validateEngines(
  engines: EngineSlot[],
  errors: string[],
  warnings: string[],
  locate?: LocateIssue,
) {
  if (!Array.isArray(engines) || engines.length > 4096) {
    errors.push('engineSlots: expected an array of at most 4096 engines.');
  } else {
    engines.forEach((engine: EngineSlot, engineIndex: number) => {
      if (
        !engine ||
        typeof engine !== 'object' ||
        !point(engine.location) ||
        ![engine.angle, engine.width, engine.length].every(Number.isFinite) ||
        engine.width < 0 ||
        engine.length < 0 ||
        (engine.width === 0) !== (engine.length === 0) ||
        (engine.contrailSize !== undefined &&
          (!Number.isFinite(engine.contrailSize) || engine.contrailSize < 0))
      ) {
        errors.push(
          `engineSlots[${engineIndex}]: finite location/angle, positive width/length (or both zero) and nonnegative contrail size required.`,
        );
      } else if (engine.style !== undefined && typeof engine.style !== 'string') {
        errors.push(`engineSlots[${engineIndex}]: expected a text style ID.`);
      } else if (engine.width === 0 && engine.length === 0) {
        locate?.('warning', warnings.length, { engineIndex: engineIndex });
        warnings.push(`engineSlots[${engineIndex}]: zero-size engine marker preserved.`);
      }
    });
  }
}

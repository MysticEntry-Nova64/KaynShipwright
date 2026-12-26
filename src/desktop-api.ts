import type { Project } from './core';

export interface SourceSummary {
  id: string;
  name: string;
  source: string;
  hullId: string;
  hullSize: string;
  error?: string;
}

export interface LibrarySummary extends SourceSummary {
  createdUTC: string;
}

export interface PackageMetadata {
  name: string;
  version: string;
}
export interface WorkspaceSnapshot {
  references?: unknown;
  packageSettings?: {
    single?: PackageMetadata;
    all?: PackageMetadata;
    singles?: Record<string, PackageMetadata>;
  };
  format: 1;
  active: number;
  documents: {
    id: string;
    project: Project;
    dirty: boolean;
    zoom: number;
    selected: string;
    tool: string;
    example?: boolean;
    autoAttempted: boolean;
  }[];
}
export interface BatchResult {
  results: {
    id: string;
    hullId: string;
    ok: boolean;
    skipped?: boolean;
    output?: string;
    error?: string;
  }[];
  directory: string;
}
export interface DesktopAPI {
  exploreRead?(kind: string): Promise<{ name: string; bytes: Uint8Array<ArrayBuffer> } | null | false>;
  inventory(): Promise<{ rows: import('./eligibility').RecordInfo[]; notes: string[] } | null>;
  equipmentIndex(): Promise<string[] | null>;
  systemIndex(): Promise<import('./system-browser').Entry[] | null>;
  gameIndex(): Promise<import('./game-browser').GameIndex | null>;
  gameDetail(serial: number, key: string, review?: boolean): Promise<import('./inspection').Detail>;
  resetWindow(): Promise<boolean>;
  workspaceRead(): Promise<{ workspace: WorkspaceSnapshot | null; warning?: string }>;
  workspaceWrite(value: WorkspaceSnapshot): Promise<boolean>;
  batch(
    items: { id: string; project: Project; preview?: string }[],
    mode: 'save' | 'ship' | 'package',
    metadata?: PackageMetadata,
  ): Promise<BatchResult | false>;
  onPrepareClose(callback: () => void): void;
  prepareExit(mode: 'recover' | 'discard'): Promise<boolean>;
  closeReady(): void;
  referenceSprites(): Promise<Record<string, string>>;
  starsectorLocation(): Promise<{
    installation: string | null;
    detected: boolean;
    needsSelection: boolean;
    warning?: string;
  }>;
  chooseStarsectorLocation(): Promise<{ installation: string; needsSelection: boolean } | false>;
  onAlreadyOpen(callback: () => void): () => void;
  save(name: string, text: string, document?: number, asCopy?: boolean): Promise<boolean>;
  assembly(mode: 'example'): Promise<import('./assembly').Design>;
  assembly(mode: 'save' | 'export', model: import('./assembly').Design): Promise<string | false>;
  exportPackage(project: Project, preview: string, metadata?: PackageMetadata): Promise<string | false>;
  libraryList(): Promise<{ entries: LibrarySummary[]; warnings: string[] }>;
  libraryGet(id: string): Promise<Project>;
  scanShips(): Promise<SourceSummary[] | false>;
  previewShip(id: string): Promise<{
    image?: string;
    name: string;
    hullSize: string;
    issues: string[];
    needsSprite?: boolean;
    message?: string;
  }>;
  importShip(id?: string): Promise<{ entry: LibrarySummary; duplicate: boolean } | false>;
}

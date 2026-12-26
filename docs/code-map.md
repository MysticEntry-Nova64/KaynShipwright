# Code map: functions, triggers and ownership

## 2.5.0 entry points

- [Selection](../src/file-selection.ts) handles project scope. File actions must operate on the chosen designs even when a different ship has focus.
- [Firing diagnostics](../src/firing.ts) feed the [inspector](../src/firing-ui.ts). Keep the [path model](../src/path-model.ts) and [canvas presentation](../src/path-canvas.ts) separate. Geometry alone cannot establish what an AI pilot will do.
- [Campaign interface](../src/campaign-ui.ts) explains the limits of repair estimates. A missing section and a ship below full hull health can recover at different times.

## Rendering and file operations

- [Marker construction](../src/marker-build.ts) and [label interaction](../src/labels.ts) distinguish a move inside one marker from a change of target.
- [Badge layout](../src/badge-layout.ts) retains one frame of numeric geometry. It checks old and new obstacle positions and constructs the search grid on demand. [Badge rendering](../src/badge-renderer.ts) updates visuals. [Selection](../src/precision-ui.ts) uses the current group membership.
- [Placement tests](../tests/badges500.test.ts) compare incremental decisions against fresh solves. Review clearance and candidate limits together when changing spacing.
- [Editor](../src/editor.ts) refreshes deferred panel contents from the active document when reopened.

- [Settings](../src/settings.ts) and [tool actions](../src/tool-actions.ts) connect preferences and contextual operations.
- [Spatial lookup](../src/spatial.ts), [SVG updates](../src/svg-patch.ts) and [tab operations](../src/tab-actions.ts) own separate interaction paths.
- [Local catalog](../native/game-catalog.cjs), [system inspection](../src/system-browser.ts) and [variant comparison](../src/variant-compare.ts) support ShipData.
- [Assembly export](../assembly-export.cjs) packages configured designs separately from ordinary layout export.
- [Sections](../src/components.ts) own grouping and copy rules. [Banks](../src/banks.ts) check ownership and fitting eligibility. [Parent planning](../src/contribution.ts) resolves missing sections for previews and export.
- [Budget](../src/component-budget.ts) reports workload contributors. [Runtime template](../Hold.java.txt) applies linked effects in game. Keep preview rules and generated behavior covered by matching loss and restoration tests.

### File operations

- [Explorer](../explorer.js) coordinates [navigation](../picker-path.js), [locations](../picker-places.js), [views](../picker-views.js), [thumbnail display](../picker-art.js), [details](../picker-info.js), [restore choices](../picker-restore.js) and [input](../src/picker-input.ts).
- [Preload](../preload.cjs) bridges the renderer to [main](../main.cjs). [Native explorer](../native/explorer.cjs) uses [places](../native/picker-places.cjs), [directory scan](../native/picker-scan.cjs), [preview](../native/picker-preview.cjs), [file information](../native/picker-info.cjs), [details](../native/picker-details.cjs) and [recovery](../native/picker-recovery.cjs).
- Follow [destinations](../native/destinations.cjs) and [publication](../native/publication.cjs) for replacement and file identity checks. See [layout review](../native/layout-review.cjs) and [workspace service](../native/workspace-service.cjs) for separate export and recovery paths.
- [Third-party parsing](../native/compat492.cjs) handles game data exceptions. Keep project and layout parsing strict.

### Workspace and rendering

- [Pan](../src/pan.ts) and [assembly view](../src/assembly-view.ts) handle canvas navigation. [Tab strip](../src/tab-strip.ts) and [list scroll](../src/tab-scroll.ts) separate active-tab visibility from per-document navigation.
- [Effect frames](../src/effect-frames.ts) schedules redraws and skips catch-up after stalls. [Control state](../src/control-state.ts) handles control updates.

## Entry points and module boundaries

| Owner | Functions / entry points | Trigger and result |
| --- | --- | --- |
| [main.cjs](../main.cjs) | `activatePrimary`, `app.whenReady`, IPC registrations | Process startup acquires a single-instance lock and creates the sandboxed window. The opt-in hidden smoke flag requires a separate explicit absolute profile before locking; default startup remains visible. A second process focuses the first. Native handlers validate sender/input before dialogs or disk writes. |
| [preload.cjs](../preload.cjs), [desktop-api.ts](../src/desktop-api.ts) | typed `window.desktop` bridge | Explicit IPC methods cross the renderer boundary. Renderer has no Node integration; new windows and navigation are denied. |
| [editor.ts](../src/editor.ts) | `load`, `newDocument`, `commit`, `render`, `draw` | Coordinates active project, view and session. `commit` validates completed edits, advances history/revision and schedules recovery. New loads add independent documents. |
| [action-map.ts](../src/action-map.ts) and [find.ts](../src/find.ts) | `matches`, `installFind` | Ordered aliases and labels resolve to existing controls. The controller handles modal focus and reveals prerequisites before delegation. |
| [inspector.ts](../src/inspector.ts) | `installInspector`, `anchoredBox` | The panel owns its disclosure and temporary right margin. Render passes one validation result to the panel and counts. Fit and changing documents clear the anchor. The SVG screen matrix remains the pointer transform. |
| [mount-rows.ts](../src/mount-rows.ts) | `mountRows` | Reuse rows only while ordered IDs agree. Refresh details and pressed state independently. Selection remains in the editor. |
| [studio-ui.ts](../src/studio-ui.ts) | `installStudioUI`, `refresh`, `filter`, `reviewState`, `fileState` | Mount search, menus and export review. Host callbacks select mounts, redraw after layout changes and obtain export checks. This module never writes projects or owns history. Installed once per window. |
| [core.ts](../src/core.ts) | `fromShip`, `parseProject`, `validate`, `toShip`, `resize`, `History` | Domain conversion, safe validation and bounded editing snapshots. Scaling validates source before cloning and candidate before publication. History retains at most 80 snapshots; immutable image strings are shared. |
| [geometry.ts](../src/geometry.ts) | `edit`, `outlineErrors`, `addEngine`, `copyEngine`, `insertVertex`, `rectangleBounds` | Pure candidate transformations and geometry rules. Invalid candidates leave the current model unchanged. |
| [geometry-editor.ts](../src/geometry-editor.ts) | `installGeometry` | Tool fields, geometry handles and context actions delegate through host editing/gesture callbacks. |
| [gesture.ts](../src/gesture.ts) | `GestureController.begin`, `finish`, `cancel`, `owns` | One owner of pointer capture. Pointer-up finishes; Escape, pointer cancellation, capture loss and window blur restore canceled state. Active state is cleared before its completion callback; capture is released in `finally`. |
| [document-session.ts](../src/document-session.ts) | `load`, `change`, `restore`, `beginLoad`, `accepts`, `beginSave`, `finishSave` | Revision identity determines dirty state. Generation tickets reject stale asynchronous loads. Save completion belongs to its captured document/revision, not whichever tab is now selected. |
| [png-drop.ts](../src/png-drop.ts) | `preparePNGDrop` | Drop/file chooser decodes a bounded PNG batch, creates unique IDs and checks liveness before publication. |
| [auto-outline.ts](../src/auto-outline.ts) | `generateOutline`, `outlineForProject`, `convex` | PNG alpha mask produces candidate bounds. Editor checks document presence, image and revision after decoding; manual changes win over late generated results. |
| [ship-library.ts](../src/ship-library.ts) | `installShipLibrary` | Browse, search, preview, add and open-copy events. Generation ownership rejects closed-dialog or superseded work. |
| [startup.ts](../src/startup.ts) | `installStartup` | Location discovery/selection, first-run guidance, second-instance notice. Missing game location does not block ordinary editing. |
| [references.ts](../src/references.ts) | `loadReference`, `drawReferences` | Class selector, comparison dialog and viewport resize. Comparison is display-only at one common scale. |
| [preview.ts](../src/preview.ts) | `previewPNG` | Export creates a labeled preview from its captured project. |
| [package-dialog.ts](../src/package-dialog.ts) | `choosePackageMetadata`, `restorePackageSettings`, `packageSettings` | Export asks for name/version; metadata is restored with workspace recovery. Cancel returns without publishing. |

## Persistence and native IO

| Owner | Boundary and contract |
| --- | --- |
| [editor.ts](../src/editor.ts) | `rememberDrop` records the active document; `snapshotWorkspace` captures all open documents; `activateDocument`/`openDropped` switch ownership. `scheduleRecovery` debounces 350 ms. Explicit saves capture their owner and serialize completion. |
| [recovery-writer.ts](../src/recovery-writer.ts) | `enqueue` owns at most one active snapshot and one replaceable pending snapshot. `drain` writes the latest pending state; `flush` awaits completion and reports terminal failure. This coalescing policy is only for recovery, never ordered explicit saves. |
| [native/workspace-service.cjs](../native/workspace-service.cjs) | `checkWorkspace`, `createWorkspaceStore`, `preflight`, `runBatch`. Up to 16 documents; 150 MB serialized recovery/batch limit. Store rotates a valid previous copy; reads fall back with a warning. Batch results retain per-document success/failure. Duplicate IDs reject before publication. |
| [save-service.cjs](../save-service.cjs) | `saveFile` writes an owned sibling staging file, verifies readback and replaces the target. Failures preserve the previous target; cleanup errors retain useful context. No power-loss durability promise. |
| [package-service.cjs](../package-service.cjs) | `buildDesignPack`, `exportPackage`, `exportFleetPackage` preflight paths, collisions, image data and IDs, then stage and verify a complete pack. Recognized existing packs have guarded replacement. Manifest v2 records hashes and `gameVerified=false`. |
| [native/file-io.cjs](../native/file-io.cjs) | `boundedRead`, `serializeJson`, `hash`. Nonfinite numbers are rejected before JSON can turn them into null; reads are checked before and after loading. |
| [import-service.cjs](../import-service.cjs) and [native/import-ipc.cjs](../native/import-ipc.cjs) | Native orchestration, dialogs and IPC registration; source parsing, library storage and image checks remain separate. |
| [native/ship-format.cjs](../native/ship-format.cjs) | Source normalization and export preservation, including grouped slots and omitted optional arrays. |
| [native/ship-source.cjs](../native/ship-source.cjs) | Game/mod discovery and hull/sprite pairing. Original inputs are read-only. |
| [native/ship-library.cjs](../native/ship-library.cjs) | Immutable library entries, summaries and copy reads. Completed work must leave pending registries. |
| [native/location-service.cjs](../native/location-service.cjs) | Installation detection, validation and remembered location. |
| [native/assets.cjs](../native/assets.cjs) | Native image/header and asset-boundary checks used by imports. |

## Representative event paths

1. **Drag → edit:** canvas pointer-down → tool candidate + `GestureController.begin` → pointer move → pointer-up/`finish` → validate/commit → revision/history → redraw/recovery debounce. Cancel restores without adding history.
2. **Save during a drag:** finish gesture → capture project and save ticket → native chooser → `saveFile` staging/readback/publication → `finishSave(ticket)` on its owning document. A later edit stays dirty.
3. **Export** opens the scope and output controls. Current, selected and all use the same validation and destination protections. Export leaves unsaved edits unchanged.
4. **Recovery:** debounce → cloned workspace → coalescing writer → bridge → serialized store write. Close with recovery flushes the final snapshot before `prepareExit`/`closeReady`.
5. **Close:** native close sends `prepare-close` → renderer dialog focuses Keep editing. Recovery waits for writes; discard drains and suppresses late writes before clearing both copies. Pending saves/exports block closure. Failure keeps designs open and re-enables actions.
6. **Import copy:** native source/parser/image checks → immutable library entry → asynchronous copy read → session ticket check → new independent document. Dialog cancellation or a newer load cannot publish stale results.

## Finding and explaining controls

Register plain-language terms in [action-map](../src/action-map.ts). Route to an existing control through [navigation](../src/navigation.ts) and check focus with both panels hidden. A search for a destructive or disruptive command must preserve the normal confirmation. [Panel state](../src/panel-state.ts) reads the old focus preference and defaults to visible panels when preferences are invalid. [Reset](../src/reset-workspace.ts) coordinates confirmation and feedback.

[Guidance](../src/guidance.ts) owns the shared tooltip and Help dialog. Keep field text short, support keyboard dismissal and leave neighboring inputs and both edge controls clickable. Exercise hover and keyboard focus against a packaged build. See [guidance checks](../tests/guidance.cjs).

## UI source and extension rules

[index.html](../index.html) owns semantic controls/dialogs; [style.css](../style.css) owns base surfaces; [studio.css](../studio.css) owns the workspace shell. Keep control IDs unique. Focus grid selectors must override the existing workspace-panel `:has(...)` selector, including the minimum-width breakpoint. Close artwork is a fixed transparent asset. The dialog-artwork helper owns image load/error listeners for decorative fallbacks only; it owns no timer, application action or preference.

Keep model mutation inside the existing validation/history boundary. Add bridge operations explicitly rather than exposing Node to the renderer. Preserve session and pointer ownership across asynchronous work. Instance-lifetime listeners belong to their one window; a future remountable controller would need a matching disposal contract. Memory bounds by item count do not alone bound payload bytes.

I wanted the new shell to remain a small presentation module so the tested geometry and IO owners stayed recognizable. I found that naming triggers and ownership at each asynchronous boundary makes stale-load, late-save and close bugs easier to review than a list of handlers alone.

## Verification pointers

The focused
`test:persistence` command includes seeded format preservation, controlled process-death
saves and writer-to-disk recovery checks, alongside existing save/recovery contracts.

`tests/*.test.ts`: domain/numerical rules, history/session ownership, staged IO and package/recovery behavior. `tests/studio-ui.cjs`: menus, search, keyboard selection, layout persistence and review-to-real-export. `geometry-ui.cjs`: tools, gestures, delayed save and package readback. `workspace-ui.cjs`: independent documents, partial batch failure/retry and restart. `close-ui.cjs`: recovery/clear failures and restart. `aim-contract.cjs` and `audit-regressions.cjs`: cancellation/settlement/ownership. `scaling-ui.cjs`: overflow rejection preserves export. `recovery-memory-ui.cjs`: real blocked-write heap retaining paths. `release-soak.cjs`: bounded repeated edits, resource counters and close layout. See [verification](verification.md) for scope and limits.

Fixed location/close artwork is documented in [Dialog artwork](dialog-artwork.md).
`dialog-artwork.ts` only supplies a text fallback for unavailable decorative
images. Startup and close keep their existing action/focus owners. There is no
appearance preference consumer, selector or project/recovery ownership here.

## Coordinate and control ownership

- [Coordinate spaces](../src/coordinate-spaces.ts) checks untyped arrays before assigning a frame. Hull points use forward and port. Image coordinates precede viewport transforms. The adapter checks every pair of a grouped location and projects the leading one.
- [Sprite paths](../src/sprite-path.ts) checks one path. The validator owns message order and navigation targets.
- [Assembly](../src/assembly.ts) clears bank controls on close and guards queued toggles. Rebuild listeners from the active design.

## Recovery and geometry

- recovery-writer.ts owns the last completed write outcome and the final drain policy. editor.ts owns the UI, scheduling barrier and request to exit.
- core.ts owns EngineSlot and validation ordering. geometry-editor.ts binds numeric and style inputs separately. desktop-api.ts uses the assembly design type through a type-only reference.
- labels.ts collects marker geometry independently of placement. assembly-grid.ts owns background strokes and dialog-lifetime.ts owns teardown for the local browser and raw data dialogs.

## Project inputs
project-input.ts owns initial record and metadata checks. core.ts coordinates the remaining domain checks. assertProject validates an embedded assembly ship in place. coordinate-spaces.ts owns grouped offset validation and projection. file-selection.ts passes a File to the active read and immediately empties the input. find.ts owns temporary search results and releases them on close, checking for a rapid reopen first.

## Rendering

- The studio's mount list owns the live button array. Its rows resolve IDs at click time. A shrink releases the tail and growth creates only the missing buttons. Issue rows are positional and resolve against the latest validation result. A change between plain and actionable rows invalidates that position and everything after it for batch reuse.
- [row-batch](../src/row-batch.ts) preserves only complete, still-attached 24-row blocks in the prefix guaranteed by the caller. Below 96 rows it renders directly. Pass zero if prefix identity is uncertain. Avoid caching detached subtrees per ship.
- [raw](../src/raw.ts) hands JSON to [preview-text](../src/preview-text.ts). Large previews use selectable text blocks with reserved line height. One longest line remains laid out to establish horizontal scrolling for typical monospaced fields. No additional application-wide state or file format. Closing removes the dialog.

### Editing and images

[PNG references](../src/png-reference.ts) check the embedded image reference syntax at import and sprite changes. The image decoder handles the payload. The editor assigns the validated reference to the SVG image's href.baseVal. [Core](../src/core.ts) owns copyProject and history branching. [History storage](../src/history-storage.ts) owns the shared depth limit and frozen flat slot reuse. The geometry editor uses copyProject for mutable drafts. Scale selection belongs to interface-layout.ts and label updates reuse canvas-frame.ts.

# Shipwright 2.2.0 verification · 12 December 2026

Windows x64, Node 26.13.1 and npm 12.2.3. The build, 83 unit tests and packaging passed. Tests ran in hidden Electron windows with disposable profiles. The packaged editor passed the launch and unsaved-close check.

- `guidance.cjs` covered the Example marker through recovery, save and reopen, seven Find phrases, hidden panels, Help, keyboard focus, tooltip bounds and dismissal. A field tip initially intercepted an inspector click. Placement now clears the panel arrows and the packaged Harbor sequence passed again.
- `harbor.cjs` checked three widths, inspector positioning, notifications and folder handling with fixtures. `menus.cjs` checked the footer, menus and dialogs. `reset.cjs` covered four panel combinations, cancellation, reset and restart.
- `resilience.cjs` checked five launches, malformed preferences, temporary panel restore, failed writes and retry, and 100 synchronous interaction cycles. `field-origins.cjs` simulated display work areas.

The checks do not establish physical multi-monitor or DPI behavior, native folder picker usability, long-session stability or how easily a first-time user understands the interface. Prior results below apply to their original versions.

## Historical Shipwright 2.1.0 verification · 12 December 2026

The Shipwright maintainer tested source `d22d4d85a2df359c865f858cb1cf71608e8bac60` from a clean Windows x64 clone with Node 26.13.1, npm 12.2.3, Electron 45.4.1 and Playwright 1.65.1. From the repository root, `npm ci` with a fresh npm cache, `npm run build`, `npm test` and `npm run package` passed. npm reported a blocked esbuild postinstall. The pinned Windows binary still built the editor. All 77 unit tests passed with no skips. Packaging verified 32 archive files against the input list and runtime metadata.

After updating the packaging dependencies, npm audit reported zero findings on the lockfile. A clean rebuild at 7980ec953eeb3e2ed4049f3c13c0cf3d26c637b0 matched all 74 files of the original 2.1.0 portable folder byte for byte. The next revision corrected the hidden capture helper for launches without an argument list. The packaged launch and unsaved-close check passed again.

The packaged executable passed the hidden launch, five outline-only class comparisons, fixed artwork and fallback, Harbor, startup, Studio and close suites. The checks included all ten Find destinations, expanded and collapsed inspector geometry, active validation counts through undo and document changes, startup with supplied location candidates, canceled and invalid folder choices, saved location reuse, export readback, saving and recovery after restart.

Tests used disposable profiles, scripted native picker outcomes and local fixtures. There was no visible-window restoration test, physical display or screen reader assessment, game playtest, live-profile migration or installed build check. Historical aim and long-session limitations remain open.

After building, set SHIPWRIGHT_EXECUTABLE to an absolute packaged executable, SHIPWRIGHT_TEST_HIDDEN to 1 and SHIPWRIGHT_LOCATION_CANDIDATES to []. Run `node -r ./tests/hidden-capture.cjs tests/harbor.cjs` first. Repeat with startup-ui.cjs, studio-ui.cjs and close-ui.cjs. Use fresh output locations. Hidden single-instance tests skip minimizing and restoring a visible window.

# Historical 2.0.1 verification

TypeScript/bundle build and all 73 unit tests passed, with no failures or skips. The actual portable executable and byte-identical side-by-side installed 2.0.1 copy, using the shipped opt-in isolated hidden smoke mode, passed fixed Wink startup with legacy Gentle/Serious preferences left unchanged, native close/Keep editing/Escape/reopen with the selected v4 farewell, exact PNG hashes/dimensions, missing-art DOM fallbacks, and supported 1080x720/1440x960 contexts at DPR1. Visual acceptance uses the reviewed portable normal-state captures and all ten reviewed installed captures, including correct fallback states. Two portable late-state negative capture frames were stale and are excluded from visual evidence; DOM assertions alone do not establish screenshot freshness. The 110px check is a supplemental below-minimum renderer probe. All owned app processes exited cleanly. Automation did not launch a visible user session; default startup guards/options were checked by the focused VM unit test. Previously verified deterministic persistence/source-round-trip/child-process fixtures are retained to reproduce this suite; they are not new mascot production behavior. Project AGENTS.md and working standards are intentional maintenance guidance. These scoped checks do not transfer every 2.0.0 suite to this release.

The source and portable runtime retain the existing application identity and workspace format. No live profile was migrated or cleared.

## Historical 2.0.0 evidence

# 2.0.0 verification

Release checks used Windows x64, Electron 45.2.1, Playwright 1.64.1 and Node 24.22.1. Tests selected the actual packaged executable and disposable profiles; native file choosers and selected failures were redirected deliberately by the harness.

- TypeScript check, esbuild bundles and 63 unit tests passed, with no skipped tests.
- 13 packaged suites passed: startup smoke, Studio, geometry, workspace, close, imports, startup/location, PNG drops, aim contracts, class references, save/gesture regressions, scaling and recovery heap retention.
- Save/readback, canceled and delayed saves, partial-write failure, batch partial failure/retry, duplicate IDs, stale/canceled imports, exact exported values, restart recovery and clear-failure paths were exercised.
- Numerical checks include nonfinite data before JSON copying, derived coordinate/polygon overflow, rejected scaling with preserved export, and validated candidate geometry. This is not a proof for every representable input.
- The repeated-use probe completed 700 edits, 70 layout switches and 70 export-review cycles. Across seven diagnostic-GC boundaries, listeners stayed at 147, DOM nodes ended at 1,395 versus 1,533 after warmup, and renderer live heap grew 105,248 bytes (about 103 KiB). This is a short bounded fixed-workspace probe, not a long-session soak or native/GPU leak proof.
- A separate real blocked-recovery-write probe submitted 13 changing states across the debounce. Retention stayed at active plus latest pending; draining wrote the newest state and released expired snapshots. Heap snapshots stayed local.
- Fresh Studio/focus and 1080×720 close/minimum-window screenshots were inspected. Keep editing has initial focus; Escape returns to editing; the saluting image decodes and fits inside the close dialog.
- The 486-frame demonstration decodes fully, loops, runs 32,400 ms at an average 15 fps and verifies the real exported package manifest. Captions/progress are presentation overlays on actual app captures.

## Review and cleanup

### Working-tree persistence regressions — 3 November 2026

Added eight regression tests to the normal suite: one generated source-format test,
four controlled process-termination tests and three writer/store integration tests.
The build passes; all 71 unit tests pass on Node 24.22.1 and Node 26.13.0, with no skips. The focused
`npm run test:persistence` subset passes 22 tests. Generated cases cover 1,024 round
trips across four fixed seeds, all eight optional-array presence patterns and group
sizes from one through eight. Inputs remain unchanged.

Twelve owned child processes terminate at acknowledged before-write, partial-stage,
complete-stage and post-rename barriers. Assertions inspect exact destination bytes
after observed child exit. Recovery checks verify exact latest/previous snapshots,
retry after a failed replacement, and coalesced flush through the native disk store.
The harness also rejects three deliberately broken isolated copies: direct target
overwrite, late snapshot capture and premature flush. These are test-validity controls,
not production defects found or fixed. Cleanup waits independently for writer settlement.

The source application's Studio (7 checks), workspace (7 checks) and close/restart
(5 checks) suites pass with disposable profiles; fresh Studio, workspace and close
screenshots were inspected. These checks exercise the rebuilt source application,
not a newly packaged or installed release. No runtime code or dependencies changed.
Performance experiments remain outside Shipwright. See [working standards](working-standards.md)
for contracts, commands and evidence limits. Controlled termination is not power-loss
verification, and deterministic generated cases are not exhaustive format coverage.

The Studio controller owns presentation and delegates edits/IO to existing owners. Its handlers were expanded for readability; accidental blank-line multiplication in the editor was removed. No speculative model/native rewrite or claimed speedup was introduced. History is bounded at 80 snapshots and shares immutable image strings. Recovery coalesces superseded pending snapshots; PNG/recovery/batch paths retain byte/pixel/document limits. Async load, save, outline and pointer ownership were reviewed against current source and exercised by existing regression paths.

Legacy tests were corrected where their expectations predated the additive workspace, hidden Studio menus and manifest v2 paths. Gesture tests now open menus through keyboard while holding a drag rather than creating a second mouse gesture. These were test-contract corrections, not evidence that the original application behavior was broken.

## Limits

No universal bug-free, overflow-free or leak-free claim. No long-duration native/GPU/OS-handle audit, exhaustive source-format compatibility, full screen-reader/high-DPI/touch audit, power-loss durability or new Starsector combat verification. An intermittent historical cold aim-drag symptom still has no confirmed root cause; current physical-direction and cancellation contracts pass. Unsupported outlines, duplicate IDs, missing sprites, skins and modular-assembly limitations remain explicit. Export is a design pack, not a complete game-ready mod.

Historical archived versions were identified and checksummed separately. They do not inherit these results.

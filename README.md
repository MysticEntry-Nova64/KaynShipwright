<div align="center">

# Kayn Shipwright

**Build the layout. Keep your place. Review the export.**

Offline Starsector hull-layout editor · Windows x64 · **2.1.0**

[Quick start](#start-building) · [Code map](docs/code-map.md) · [Release history](docs/releases.md)

</div>

![In Canvas focus, the inspector retracts without moving Verdant. Find opens the inspector again.](docs/images/shipwright-showcase.gif)

**New in [2.1.0](docs/release-2.1.0.md)** · Press **Ctrl + F** to find a tool or type **inspector** to bring back hidden properties and export checks.

## Start building

1. Follow the [build instructions](#tested-source) to launch the editor from source. To create a portable Windows folder, run `npm run package`, then open **Kayn Shipwright.exe** inside it.
2. Use **Open / import** to open a project, import a PNG, browse Starsector ships, or load the example. PNG batches can be dropped anywhere in the window.
3. Select a mount or choose **Weapons**, **Engines**, **Shield**, or **Collision bounds**. Edit with handles or exact fields. Undo and Redo track completed edits.
4. **Save project** keeps an editable `.shipwright.json` with its embedded sprite. **Review export** checks the chosen scope and format before the destination step.

Game files are read-only import sources. New copies keep their own IDs. A design package still needs gameplay stats, variants, mod metadata and game testing before release as a mod.

## Find your way around Harbor

Use **Find** beside the version or **Ctrl + F** to reach tools, layers, settings, the import browser and export review. Enter opens the first result. Escape returns to the previous control. A result in a hidden sidebar switches to Studio. The layout choice is remembered.

In **Canvas focus**, click the turquoise chevron or focus it and press Enter or Space. Closing the inspector keeps the drawing in place. Use **Fit** to recenter. A red × counts errors and a yellow triangle counts warnings for the selected design. Search for **inspector** to reopen the panel. Check every open design if workspace recovery fails. Corrections trigger another recovery attempt.

If Oops appears, choose the Starsector installation folder containing `starsector-core`. **Not now** lets you continue editing. If the location is still unknown at the next launch, Shipwright will ask again. Use Find and type **folder** to open the import browser later.

![Missing installation prompt with folder guidance and a temporary Not now option](docs/images/shipwright-2.1.0-oops.png)

## A workspace with room to think

| Studio, the default | Canvas focus, your choice |
| --- | --- |
| Tools and searchable mounts on the left, canvas in the middle, selected properties on the right. | Wider canvas with compact tool and mount pickers; the inspector remains available. |
| Less-used ship, placement and layer settings open when needed. | Keeps the same design, edits, history and zoom. The layout choice is remembered. |

<details>
<summary>See the two layouts</summary>

![Studio workspace](docs/images/studio.png)

![Canvas focus workspace](docs/images/canvas-focus.png)

</details>

## What you can edit

| Area | Controls and behavior |
| --- | --- |
| Weapons | Position, grouped positions, category, size, mount type, direction, firing arc and mirror copy. Selected mounts keep their label visible. |
| Engines | Add, copy, mirror and delete; position, width, exhaust direction/length, contrail and style. |
| Shield | Center and radius. Radius zero hides the editor circle; gameplay shield type remains a ship stat. |
| Collision | Validated closed outline, nearest-edge insertion, vertex movement/deletion, rectangle/clear actions and collision radius. PNG drafts can receive an automatic outline. |
| Scale | Resize hull and geometry together; compare with class references at a common scale. |
| Workspace | Up to 16 designs, independent history/view state, recovery of unsaved drafts, Save All and batch layout export. |
| Library | Search game/mod sources, preview sprites and open independent copies from a persistent import library. |

Right-click the canvas for the tool menu. Escape cancels an active gesture. Save and export finish an active gesture before taking their snapshot.

## Know what is kept

**Save** writes an editable project. **Export** writes a layout or design package and does not mark unsaved work as saved. **Recovery** restores open designs after restart; undo history starts fresh.

The close screen offers **Keep editing**, **Close with recovery**, and **Close all**. Keep editing has initial focus; Escape returns to the workspace. Close with recovery waits for the write. Close all explicitly clears the two workspace recovery copies; saved project files stay on disk.

![Current farewell assistant and explicit close choices](docs/images/shipwright-2.1.0-close.png)

Design packages contain editable projects, `.ship` layouts, sprites, labeled previews and one SHA-256 manifest. Combined export creates one pack for all selected designs. Package name/version are export metadata. Recognized packages update through staged publication; unrecognized folders and conflicting paths block replacement.

## Develop and verify

### Tested source

The maintainer verified Shipwright 2.1.0 at `d22d4d85a2df359c865f858cb1cf71608e8bac60`. To reproduce that source, run `git switch --detach d22d4d85a2df359c865f858cb1cf71608e8bac60` from a clone, then use the commands below at the repository root. See [verification](docs/verification.md) for packaged checks and limits.

Use a Node runtime that supports direct TypeScript execution. The source revision above was tested on Windows x64 with Node 26.13.1 and npm 12.2.3. Dependencies are pinned in `package-lock.json`.

Follow the [working standards](docs/working-standards.md) for ownership, file preservation,
failure/recovery checks and evidence. `npm run test:persistence` runs the focused file
and recovery regressions; the full `npm test` command includes them too.

```sh
npm ci
npm run build
npm test
npm start
```

Verdant and the project’s UI artwork are included. The five Starsector class-reference PNGs stay in the user’s game installation. Opening the comparison reads available sprites locally. Without a game installation, the comparison draws labeled outlines at the original reference dimensions. Both modes use the same scale.

```sh
npm run package
```

For an isolated verification of the portable build, run these commands from the checkout root. An empty installation list exercises the dimensions-only comparison. To also check locally installed reference sprites, use a fresh profile and set `SHIPWRIGHT_LOCATION_CANDIDATES` to a JSON array containing the game installation folder.

```powershell
$env:SHIPWRIGHT_EXECUTABLE = (Resolve-Path 'release-v2.1.0/portable/Kayn Shipwright-win32-x64/Kayn Shipwright.exe').Path
$env:SHIPWRIGHT_USER_DATA = Join-Path ([IO.Path]::GetTempPath()) ('shipwright-check-' + [guid]::NewGuid())
$env:SHIPWRIGHT_TEST_HIDDEN = '1'
$env:SHIPWRIGHT_LOCATION_CANDIDATES = '[]'
npm run test:packaged
npm run test:classes
node -r ./tests/hidden-capture.cjs tests/harbor.cjs
```

For the other UI suites, use an ordinary test window with a disposable profile:

```powershell
$env:SHIPWRIGHT_EXECUTABLE = (Resolve-Path 'release-v2.1.0/portable/Kayn Shipwright-win32-x64/Kayn Shipwright.exe').Path
Remove-Item Env:SHIPWRIGHT_TEST_HIDDEN -ErrorAction SilentlyContinue
$env:SHIPWRIGHT_USER_DATA = Join-Path $PWD 'test-results/disposable-profile'
node tests/studio-ui.cjs
node tests/geometry-ui.cjs
node tests/workspace-ui.cjs
node tests/close-ui.cjs
node tests/release-soak.cjs
```

See [verification](docs/verification.md), [functions, triggers and ownership](docs/code-map.md), [import behavior](docs/import-from-starsector.md), and [debugging](docs/debugging.md).

For previous versions and their individual verification records, see the [release history](docs/releases.md).

## License and artwork

The original editor code in this checkout is available under the Apache License, Version 2.0 with the Commons Clause License Condition v1.0. You may use, modify and share it under the [combined terms](LICENSE). The condition restricts selling products or services whose value comes entirely or substantially from the editor. It does not grant rights to supplied ships or sprites, other artwork, screenshots, or third-party software. Portable builds made from this checkout include the terms in `LICENSE-Shipwright.txt` beside the executable, alongside the Electron and Chromium notices.

The source checkout uses fixed state artwork: v11 Wink for the missing-location
Oops guide and a separate farewell salute for closing. See
[dialog artwork](docs/dialog-artwork.md) for provenance and both source and packaged checks.

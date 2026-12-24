<div align="center">

# Kayn Shipwright

**Build the layout. Keep your place. Review the export.**

Offline Starsector hull-layout editor · Windows x64 · **2.4.5**

**[Download Windows x64](https://github.com/MysticEntry-Nova64/KaynShipwright/releases/download/v2.4.5/Kayn-Shipwright-2.4.5-win-x64.zip)** · [Quick start](#start-building) · [Code map](docs/code-map.md) · [Release history](docs/releases.md)

</div>

![Verdant in the Graphite workspace](docs/images/shipwright-2.4.5.png)

**[What's new in 2.4.5](docs/release-2.4.5.md)** · [Build from source](#tested-source) · [Verification](docs/verification.md)

The Windows executable uses a self-signed Kayn.Corp certificate. Windows may show an unknown publisher. Compare the ZIP with the [published checksum](https://github.com/MysticEntry-Nova64/KaynShipwright/releases/download/v2.4.5/Kayn-Shipwright-2.4.5-win-x64.zip.sha256) before extracting it.

## Start building

1. Get the **Windows x64 ZIP** from [GitHub Releases](https://github.com/MysticEntry-Nova64/KaynShipwright/releases). Extract the entire folder and run **Kayn Shipwright.exe**. Keep the files together. For development, follow the [source instructions](#tested-source).
2. Use **Open / import** to open a project, import a PNG, browse Starsector ships, or load the example. PNG batches can be dropped anywhere in the window.
3. Select a mount or choose **Weapons**, **Engines**, **Shield**, or **Collision bounds**. Edit with handles or exact fields. Undo and Redo track completed edits.
4. **Save project** keeps an editable `.shipwright.json` with its embedded sprite. **Review export** checks the chosen scope and format before the destination step.

Game files are read-only import sources. New copies keep their own IDs. A design package still needs gameplay stats, variants, mod metadata and game testing before release as a mod.

## Choose the right design

Search the current folder and sort beside the Compact or Details selector. Select a project to check its sprite, hull ID and dimensions before opening it. Use **Windows dialog…** for the native picker.

![Open project with a Verdant preview and the sort and view controls](docs/images/explorer-2.4.5.png)

<details>
<summary>What if Shipwright cannot find Starsector?</summary>

Choose the installation folder containing `starsector-core`. **Not now** lets you continue with the example. If detection still fails, Shipwright will ask again at startup.

![Installation folder choices](docs/images/oops-2.4.5.png)
</details>

## Design for damage

Use **Ctrl + F** to find **Ship assembly**. Select a section and open **Parent support → Reactor, weapons & backup → Weapon bank**. Assign a main-hull Light Autocannon fitted in every loadout. Set its remaining damage after section loss, then preview losing the controller and its backup. Zero stops firing. Armor affects the final damage.

![A missing port section with 45% reserve and the starboard gun at full power](docs/images/weapon-bank-2.4.5.png)

## Select overlapping mounts

A numbered circle groups nearby markers. Open it to choose the exact mount. Use the arrow keys to highlight an entry, **Enter** to select it or **Esc** to dismiss the list. Adjust the firing arc in the inspector. Version 2.4.5 reuses unchanged marker positions during edits, so a crowded layout needs less repeated work.

## Find your way around

- Press **Ctrl + F** to find a property or action, even with a panel hidden. **Help** explains the canvas. **Settings** includes keyboard movement, scale, density and the Graphite, Harbor and Folio themes.
- Hold the middle mouse button and drag to pan the ship or assembly canvas. Use **Fit** to bring the design back into view.
- Use **Ctrl + click** to select several compatible markers. Use the arrow keys to move them together. Holding an arrow groups movement into one Undo step. Escape cancels a gesture.
- Use **Ship definition & scale** to move the hull center or open the assembly editor. The **Mass** overlay locates the hull origin. The collision scan radius and the shield radius are separate.
- Open **ShipData** to inspect local hulls, skins, variants and wings. Compare performance and check system requirements before committing to a loadout. Campaign estimates depend on your assumptions.
- Right-click a ship tab for document operations. Collapse either panel with its edge arrow. **Reset** offers to restore the workspace.

## Know what is kept

**Save** writes an editable project. **Export** writes a layout or design package and does not mark unsaved work as saved. **Recovery** restores open designs after restart; undo history starts fresh.

The close screen offers **Keep editing**, **Close with recovery**, and **Close all**. Keep editing has initial focus; Escape returns to the workspace. Close with recovery waits for the write. Close all explicitly clears the two workspace recovery copies; saved project files stay on disk.

Design packages contain editable projects, `.ship` layouts, sprites, labeled previews and one SHA-256 manifest. Combined export creates one pack for all selected designs. Package name/version are export metadata. Recognized packages update through staged publication; unrecognized folders and conflicting paths block replacement.

## Develop and verify

### Tested source

Run these commands from the 2.4.5 checkout. See [verification](docs/verification.md) for packaged checks and limits.

Use a Node runtime that supports direct TypeScript execution. This version was tested on Windows x64 with Node 26.15.0 and npm 12.2.3. Dependencies are pinned in `package-lock.json`.

Run `npm run test:persistence` for file and recovery tests. The full `npm test` suite includes these checks.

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
$env:SHIPWRIGHT_EXECUTABLE = (Resolve-Path 'release-v2.4.5/portable/Kayn Shipwright-win32-x64/Kayn Shipwright.exe').Path
$env:SHIPWRIGHT_USER_DATA = Join-Path ([IO.Path]::GetTempPath()) ('shipwright-check-' + [guid]::NewGuid())
$env:SHIPWRIGHT_TEST_HIDDEN = '1'
$env:SHIPWRIGHT_LOCATION_CANDIDATES = '[]'
npm run test:packaged
```

See [verification](docs/verification.md), [functions, triggers and ownership](docs/code-map.md) and [import behavior](docs/import-from-starsector.md).

For previous versions and their individual verification records, see the [release history](docs/releases.md).

## License and artwork

The original editor code in this checkout is available under the Apache License, Version 2.0 with the Commons Clause License Condition v1.0. You may use, modify and share it under the [combined terms](LICENSE). The condition restricts selling products or services whose value comes entirely or substantially from the editor. It does not grant rights to supplied ships or sprites, other artwork, screenshots, or third-party software. Portable builds made from this checkout include the terms in `LICENSE-Shipwright.txt` beside the executable, alongside the Electron and Chromium notices.

The source checkout uses fixed state artwork: v11 Wink for the missing-location
Oops guide and a separate farewell salute for closing. See
[dialog artwork](docs/dialog-artwork.md) for the artwork details and verification links.


## Development checks

After installing project dependencies, run `npm run quality:setup` and `npm run quality` from the repository root.

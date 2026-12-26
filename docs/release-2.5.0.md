# Kayn Shipwright 2.5.0

## What changed

Save selected designs from the arrow beside Save project. Export combines scope, output and validation in one dialog. Inspect firing paths and conditional obstructions before committing to a layout. The campaign planner explains when section restoration can differ from the fleet repair estimate.

## Updating from 2.4.5

Save your projects and close the previous version before opening 2.5.0. Extract the complete ZIP into a new folder. Keep the executable and its supporting files together. The application uses the existing Kayn Shipwright profile. Keep independent project copies before editing. Workspace recovery does not preserve Undo history.

## Try it with Verdant

1. Open a copy of your project alongside Verdant. Use **Save project** for one design or its arrow to choose several.
2. Select **Export** and choose Current design, Selected or All designs. Select a layout or design package. Follow a warning to inspect the geometry before writing files.
3. Try the weapon path preview with a modular ship. Treat conditional wreck paths as information. A clear path cannot guarantee a shot.
4. In campaign planning, check remaining tank capacity after a section is lost. Repairing the tank restores space. The fleet estimate may understate the time until a detached section returns.

![Verdant export with a shield warning](images/export-2.5.0.png)

## Limits

Some existing game and mod files use repeated slot IDs or irregular outlines that require review before re-export. Keep the source files. A successful import alone does not establish a safe round trip. Save a separate project before closing. Workspace recovery does not retain Undo history.

See [verification](verification.md) for tested scope.

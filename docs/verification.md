# Shipwright 2.4.5 verification · 24 December 2026

The Windows x64 build passed TypeScript compilation, static checks and 286 automated tests including 26 persistence checks. The package check matched 76 source inputs and 77 application archive entries.

Packaged checks exercised the project picker, geometry, workspace, close protection, state artwork, assembly and export workflows, and all four tools in Graphite, Harbor and Folio. Isolated checks with the signed executable covered project recovery, repeated saves, cancellation, skipping, copying and replacing existing projects. The screenshots use sample data.

All 74 extracted files matched the package. The extracted executable opened with 23 example mounts and passed the unsaved-close check. The embedded signature and signed image digest matched the expected Kayn.Corp certificate and executable before and after extraction. Windows reported an untrusted root. The [release notes](release-2.4.5.md) list the hashes.

The signed build completed 540 mixed editing cycles across two documents with 14 and 1,214 mounts, including edits, Undo, Redo, zoom, sidebars and assembly transitions. No page errors were recorded. A separate offline renderer reload opened Verdant and ran Compare size without external page requests. This check covers the observed page workflow only.

## Source and signed download

This repository starts with the cleaned 2.4.5 source. The Windows ZIP is the original signed distribution. Two text files inside the application archive have since been updated to describe the public artwork collection (`assets/ui/CREDITS.txt` and `docs/mascot-provenance.md`). All other archive entries matched on the clean rebuild. Use the published ZIP and checksum to verify the signed download.

## Limits

These checks used isolated application profiles. They do not establish compatibility with every mod or display configuration. No new Starsector campaign or combat runs were performed for this package. Test Lab measurements still show variable renderer memory retention and mixed activation times for dense designs.

[Release history](releases.md)

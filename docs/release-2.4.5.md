# Kayn Shipwright 2.4.5

The Windows x64 editor now includes the changes through Test Lab 5.00.

- Edit firing arcs on crowded ships with less repeated work. Overlapping markers reuse their positions when the surrounding geometry stays the same.
- Move between parts of one marker without repeatedly recalculating labels.
- Hidden panels defer work until reopened. The editor then refreshes their contents for the active ship.
- The file explorer skips obsolete thumbnail work when you change folders.

Switching very dense documents can still take time. Renderer memory can remain elevated after editing. This release makes no general memory reduction claim.

## Download and verify

Extract the complete ZIP and run **Kayn Shipwright.exe** from that folder. Keep your saved projects separate. The executable carries a self-signed **Kayn.Corp** signature without a timestamp. Windows does not automatically trust this publisher. No certificate installation is required.

| SHA-256 | Value |
| --- | --- |
| Windows ZIP | `0adb3909708c28903dce03944216cbd3c9be4c485a64977f754aae7994d22cb3` |
| Executable | `47a608b9c0c07bca62a9a73f23b4a4f4e1b1ccef9636e733a33e3cb42078d0e5` |
| Signing certificate | `a5400530ee3af871f2864a148eab838fb6bf1a3d58cd8fd8de7fffca59469997` |

[Illustrated guide](https://github.com/MysticEntry-Nova64/KaynShipwright/blob/v2.4.5/README.md) · [Verification](https://github.com/MysticEntry-Nova64/KaynShipwright/blob/v2.4.5/docs/verification.md)

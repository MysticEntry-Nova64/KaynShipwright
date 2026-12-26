# Verify Kayn Shipwright 2.5.0

From the folder containing the Windows ZIP, run this in PowerShell.

~~~powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\Kayn-Shipwright-2.5.0-win-x64.zip
~~~

Compare the full result with the ZIP SHA-256 below before extracting. If they differ, stop and check the download.

| Artifact | SHA-256 |
| --- | --- |
| ZIP | 19167bfacfb813094d9b7a8874638819beb9c0e09f30c2b560bb2b615edf0a78 |
| Kayn Shipwright.exe | 7638D36DDC6F053CAA410554049CB93CF773C5A5A9B39F2878B2D49BD3B28088 |
| Kayn.Corp signing certificate | A5400530EE3AF871F2864A148EAB838FB6BF1A3D58CD8FD8DE7FFFCA59469997 |

The executable has a self-signed Kayn.Corp signature without a timestamp. Local verification matched the expected certificate and signed image digest before and after extraction. Windows did not trust the certificate root. This is not a Windows trusted-publisher signature. No trust-store changes are required by the editor.

## Verification scope

All 74 extracted files matched the distribution. Tests included copied 2.4.5 recovery data, portable startup, workspace behavior, keyboard focus and simulated interface scaling. Physical monitor transitions and spoken screen-reader output still require hands-on evaluation. Selected ship files with duplicate IDs, irregular boundaries or unresolved sprites require inspection.

[Previous 2.4.5 verification](verification-2.4.5.md)

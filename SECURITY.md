# Security policy

## Supported versions

Security fixes target the latest stable [Kayn Shipwright release](https://github.com/MysticEntry-Nova64/KaynShipwright/releases/latest). Earlier releases may not receive fixes. Please check the latest release before reporting an issue when it is safe to do so.

## Report a security concern privately

Use [Report a vulnerability](https://github.com/MysticEntry-Nova64/KaynShipwright/security/advisories/new) while signed in to GitHub. Include the Shipwright version, operating system, affected feature, observed impact and a minimal description of what happened.

Please remove personal information, credentials, private project files and unrelated log content. Avoid posting sensitive details in public issues or pull requests. Allow time for review and coordinate public disclosure with the maintainer through the private report.

## Verify the Windows download

Download the ZIP and its matching checksum from the same official release. Before extracting, run the following in PowerShell from the download folder, substituting the exact filename for your version.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\Kayn-Shipwright-2.4.5-win-x64.zip'
```

Compare the entire hash with the checksum and release notes. If they differ, stop and report the discrepancy privately. A matching checksum confirms file integrity against the published value.

The [2.4.5 release notes](https://github.com/MysticEntry-Nova64/KaynShipwright/blob/v2.4.5/docs/release-2.4.5.md) also list the executable and signing certificate hashes. That release uses a self-signed Kayn.Corp certificate without a timestamp. Windows may show an untrusted publisher. You do not need to install a certificate.

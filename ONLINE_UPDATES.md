# Uno Lite System Online Updates

This app keeps the current Electron Forge build system and Windows NSIS installer. It does not use electron-builder update metadata, `latest.yml`, or `.blockmap` files.

## Update Channel

- Channel: `stable`
- Base URL: `https://devmustapha.vercel.app/unolitesystem/stable`
- Windows manifest URL: `https://devmustapha.vercel.app/unolitesystem/stable/windows/latest.json`
- macOS manifest URL: `https://devmustapha.vercel.app/unolitesystem/stable/macos/latest.json`
- Legacy Windows alias: `https://devmustapha.vercel.app/unolitesystem/stable/latest.json`

Expected platform-specific `latest.json`:

```json
{
  "version": "1.1.1",
  "url": "https://devmustapha.vercel.app/unolitesystem/stable/Uno-Lite-System-Setup-1.1.1.exe",
  "releaseNotes": "Arabic/English release notes",
  "releaseNotesAr": "ملاحظات الإصدار بالعربية",
  "releaseNotesEn": "English release notes",
  "sha256": "optional checksum",
  "channel": "stable",
  "platform": "windows",
  "forceUpdate": false,
  "minSupportedVersion": "1.1.0",
  "fileSize": null,
  "publishedAt": "2026-05-31T15:35:00.000Z"
}
```

## Build A New Version

1. Update `version` in `package.json`.
2. Build the Windows installer with Electron Forge:

```bash
yarn make --platform=win32
```

3. Find the generated installer under `out/`.
4. Rename or copy it to the public update filename format:

```text
Uno-Lite-System-Setup-<version>.exe
```

Example:

```text
Uno-Lite-System-Setup-1.1.1.exe
```

## Upload To Vercel

Upload both files to the stable update folder:

```text
/unolitesystem/stable/Uno-Lite-System-Setup-1.1.1.exe
/unolitesystem/stable/windows/latest.json
/unolitesystem/stable/latest.json
```

Keep `/unolitesystem/stable/latest.json` as a Windows alias for already-installed legacy app versions. New Windows versions check `/windows/latest.json` first and fall back to the legacy alias. New macOS versions check only `/macos/latest.json`.

The app downloads only the URL from the platform-specific manifest. Do not point it to private GitHub artifacts and do not put GitHub tokens in the client app.

## Create `latest.json`

Generate a SHA-256 checksum for the installer. The checksum is optional, but production releases should include it.

On macOS/Linux:

```bash
shasum -a 256 Uno-Lite-System-Setup-1.1.1.exe
```

On Windows PowerShell:

```powershell
Get-FileHash .\Uno-Lite-System-Setup-1.1.1.exe -Algorithm SHA256
```

Then publish:

```json
{
  "version": "1.1.1",
  "url": "https://devmustapha.vercel.app/unolitesystem/stable/Uno-Lite-System-Setup-1.1.1.exe",
  "releaseNotes": "اكتب ملاحظات الإصدار هنا / Write release notes here",
  "releaseNotesAr": "اكتب ملاحظات الإصدار هنا",
  "releaseNotesEn": "Write release notes here",
  "sha256": "PASTE_SHA256_HEX_HERE",
  "channel": "stable",
  "platform": "windows",
  "forceUpdate": false,
  "minSupportedVersion": "1.1.0",
  "fileSize": null,
  "publishedAt": "2026-05-31T15:35:00.000Z"
}
```

`url` must be a public HTTPS direct link to the `.exe` file before release. A GitHub Actions artifact page URL can be used while drafting the manifest for display, but the app blocks download until the URL points directly to an `.exe`.

For macOS, publish `/unolitesystem/stable/macos/latest.json` with `"platform": "macos"` and a public HTTPS direct URL ending in `.dmg`, `.pkg`, or `.zip`. Windows manifests must use `"platform": "windows"` and a direct `.exe` URL.

## GitHub Actions Output

The Windows workflow still runs:

```bash
yarn make --platform=win32
```

It uploads:

- `windows-installer`: the generated Forge `Setup.exe` artifact.
- `vercel-update-files`: a Vercel-ready renamed installer, `windows/latest.json`, and legacy Windows `latest.json`.

Download `vercel-update-files` and upload its contents beside each other on Vercel.

## Moving From Vercel To A VPS

The updater is manifest-based. To move hosting later:

1. Host the installers and platform-specific manifests on the VPS over HTTPS.
2. Keep the same manifest shape.
3. Change only the base update URL constants in `src/main/updateService.js`.
4. Build and release one transition version through the old Vercel URL.

## Safety Model

- Renderer never downloads or executes installers directly.
- Main process fetches `latest.json`, downloads the installer, verifies optional SHA-256, creates a pre-install backup, launches the NSIS installer through the Windows shell so UAC can run normally, and quits the app only after the shell accepts the launch.
- Installation is not silent by default.
- User data remains in `app.getPath("userData")`, outside the installation directory.
- Runtime database, settings, license files, uploads, product images, repair images, and update backups are not stored in the application installation folder.
- If `userData` is detected inside the install directory, install is blocked and the UI reports a migration plan to move data to `app.getPath("userData")`.

## Manual QA Checklist

- No internet: check should show an Arabic connection error.
- Vercel unavailable: check should show an Arabic server/update error.
- Invalid `latest.json`: check should show an Arabic invalid manifest error.
- No update available: same or lower manifest version should show no update.
- Update available: newer manifest version should enable download.
- Download progress: progress bar should update while downloading.
- Interrupted download: partial `.download` file should not be treated as installable.
- Checksum success: matching `sha256` should allow install.
- Checksum failure: mismatched `sha256` should delete the installer and block install.
- Backup success before install: backup folder should be created under `userData/backups/updates/`.
- Backup failure blocks install: installer must not launch if backup fails.
- Installer launches correctly: user sees the normal NSIS installer UI.
- Database remains safe after update: existing records are still present.
- License remains active: installed license still validates after update.
- Images remain available: product and repair images still render.
- Settings remain unchanged: app config and shop settings persist.
- Windows legacy compatibility: `/stable/latest.json` still serves the Windows manifest.
- Windows new path: `/stable/windows/latest.json` is preferred.
- macOS isolation: `/stable/macos/latest.json` serves only `"platform": "macos"` releases.
- Platform mismatch: a Windows manifest must be rejected on macOS and a macOS manifest must be rejected on Windows.

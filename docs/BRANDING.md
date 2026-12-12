# App logo and macOS icon

Version 0.13.1 replaces the default Electron icon and the sidebar’s “iq” text mark with an original teal speech bubble and question mark. The mark represents question comprehension. It is original project artwork covered by the repository’s MIT license.

## Source and generated files

| File | Purpose |
|---|---|
| `assets/app-icon.svg` | Canonical vector artwork, embedded in the sidebar by esbuild |
| `assets/app-icon.png` | Generated 1024×1024 PNG, used by the development Dock icon and README |
| `assets/app-icon.icns` | Generated macOS application icon, configured in the packager |
| `scripts/render-icon.swift` | Local AppKit renderer preserving the transparent outer margin |
| `scripts/build-icon.mjs` | Builds the renderer and assembles the icon with Apple’s `iconutil` |

Edit the SVG, then run on the supported Apple silicon development Mac:

```sh
npm run build:icon
```

The existing macOS SDK/Swift toolchain is required. No web service or additional package is used. The command produces the standard ten iconset entries at 16, 32, 128, 256 and 512 points, each at 1× and 2×, under ignored `.cache/app-icon/AppIcon.iconset/`. Pixel dimensions range from 16 to 1024. Commit the SVG and generated PNG/ICNS together. `npm run build` also regenerates the assets before building the app.

The sidebar embeds the SVG as a data URL, so it works with the packaged app’s existing content security policy. Development launches explicitly set the Dock image; packaged launches use `CFBundleIconFile` and the bundled ICNS. The application identifier and capture permissions are unchanged.

## Verification requirements

For a branding change:

1. Inspect the 1024-pixel PNG and small 16/32/64-pixel renders for legibility, alignment and transparent outer margins.
2. Run `npm run typecheck`, `npm test` and `npm run package`. Run `npm run test:native` if helper metadata or native files change.
3. Confirm all ten iconset dimensions and alpha channels. Read the packaged `Contents/Info.plist`, resolve `CFBundleIconFile` in `Contents/Resources`, and compare that file with the source ICNS.
4. Open the packaged app and verify the sidebar image loads with no clipped layout or missing asset. Check the packaged icon preview. Exercise full and compact navigation without starting capture.
5. Keep capture/recognition/extraction sources unchanged for a logo-only patch. Icon checks do not establish meeting-client, transcription or distribution qualification.

Launch the newly packaged version when checking the icon. An already running older build continues to show its old icon; quit it normally and open the new bundle. Do not clear system icon caches or reset permissions as part of this workflow.

## Recorded local verification

The v0.13.1 verification result is recorded in [project status](../PROJECT_STATUS.md). Local runtime screenshots and asset/package inspection are stored under ignored `qualification/local/branding/`. Generated speech and human-recording studies are outside this visual change.

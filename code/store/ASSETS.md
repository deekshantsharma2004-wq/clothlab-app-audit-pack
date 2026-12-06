# Store Assets — Icon, Splash & Feature Graphic (verified 2026-12-06, L5 re-verified)

All measurements taken with Python PIL + `file` on 2026-12-06. Source logo is the real brand file `assets/icon.png` (green #14432F tile, white t-shirt outline + sparkles). No redraw, no AI-generated lookalike anywhere in this pack. No artwork was upscaled or invented in this fix round.

## Source files in `assets/` (actual px, re-verified L5)

| File | Dimensions (actual) | Mode | Size | Verdict |
|---|---|---|---|---|
| `assets/icon.png` | 512×512 | P (palette PNG) | 58,876 bytes (57.5 KB) | Meets Play icon spec (512×512 PNG ≤1024 KB) |
| `assets/splash-icon.png` | 512×512 | P | 58,876 bytes (57.5 KB) | Same artwork; used with `resizeMode: contain` on #14432F splash bg in `app.json` |
| `assets/favicon.png` | 512×512 | P | 58,876 bytes | Web favicon source (Expo generates sizes) |
| `assets/android-icon-foreground.png` | 512×512 | P | 58,876 bytes | Adaptive icon foreground — see safe-zone warning below |
| `assets/android-icon-background.png` | 512×512 | RGBA | 17,549 bytes | Adaptive icon background |
| `assets/android-icon-monochrome.png` | 432×432 | RGBA | 4,140 bytes | Themed-icon monochrome layer |

`file` output (L5): `icon.png: PNG image data, 512 x 512, 8-bit colormap`; `android-icon-foreground.png: PNG image data, 512 x 512, 8-bit colormap`; `android-icon-background.png: 512 x 512, 8-bit/color RGBA`; `android-icon-monochrome.png: 432 x 432, 8-bit/color RGBA`.

## Store-ready exports in `store/assets/`

| File | Dimensions (actual) | Size | Status |
|---|---|---|---|
| `play-icon-512.png` | 512×512 | 58,876 bytes (57.5 KB) | Verified copy of `assets/icon.png` (identical md5) — ready for Play Console upload |
| `apple-icon-1024.png` | 1024×1024 | 586,220 bytes | PROVISIONAL: 2× LANCZOS upscale of the real 512 source (Apple requires 1024×1024). Replace with a native ≥1024 px source before App Store submission for full sharpness. |
| `feature-graphic-1024x500.png` | 1024×500 | 70,006 bytes | HTML/CSS render (headless Chromium), solid green background, no transparency — ready for Play Console upload. Source: `store/assets-src/feature-graphic.html` |

## Native ≥1024 source requirement (M-17)

- Apple requires a **1024×1024** App Store icon. The only native brand source in the repo is **512×512** (`assets/icon.png` and copies). The current `apple-icon-1024.png` is a provisional 2× upscale of that 512 source — acceptable as a placeholder, not as a final submission asset.
- **Required before App Store submission:** founder supplies (or approves) a native **≥1024×1024** logo source exported from the original brand artwork (vector or high-res master). Do NOT upscale-invent artwork and do NOT generate an AI lookalike. Once supplied, re-export `apple-icon-1024.png` at 1024×1024 from the native source and re-verify dimensions with `file`/PIL.
- Play does not need this: Play icon spec is 512×512, already met natively.

## Adaptive icon foreground — safe-zone warning (L-11)

- **Finding:** `assets/android-icon-foreground.png` is **byte-identical to `assets/icon.png`** (same md5 `0630dcbfef48f7e40efb468362b380cc`, same 58,876 bytes, fully opaque — alpha 255 everywhere). It is a full-bleed tile, not a glyph on transparency.
- **Why it matters:** Android adaptive icons composite foreground over background on a 108dp canvas and mask it (circle, squircle, rounded square, etc. per launcher). Only the centre **72dp safe zone** (66% of the canvas) is guaranteed visible under every mask. A full-bleed opaque foreground hides the background layer entirely and its edges/corners will be cropped differently per launcher — the tile can look cut or off-centre.
- **Requirement (documented, not redrawn here):** before Play submission, export a proper adaptive foreground from the brand master: transparent background, t-shirt glyph centred inside the 72dp safe zone with padding on all sides, background layer = solid brand green (#14432F) or the existing background image. Verify on at least circle + squircle masks (Android Studio / Expo icon preview) before submission. **Do not redraw brand art in this lane** — founder-approved export from the master only.
- Current `app.json` adaptiveIcon config (`foregroundImage` + `backgroundImage` + `backgroundColor #14432F` + `monochromeImage`) is structurally correct; only the foreground artwork needs the safe-zone export.

## Splash note

`app.json` splash uses `assets/splash-icon.png` (512×512) with `resizeMode: contain` over background `#14432F`, so the logo stays centred and un-cropped on all phone sizes. No store listing asset is needed for splash; verified here only so the pack is complete.

## Open items

- Founder to supply (or approve) a native ≥1024×1024 logo source to replace the provisional Apple upscale (M-17).
- Founder-approved adaptive foreground export with safe-zone padding (L-11).
- Final package name confirmation does not affect these assets.

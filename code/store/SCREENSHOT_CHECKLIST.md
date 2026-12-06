# Store Screenshot Checklist

Full plan with shot order, captions, and capture notes: see `SCREENSHOT_PLAN.md` in this folder.

Capture on real phone sizes after the founder picks the final design (pilot look is provisional). English UI only.

**Status (H-19): NOT-FIXABLE-NOW for capture** — final shots need a production build on real devices (Android phone + iPhone). No store-final screenshots exist yet.

## Shots (8, in store order — detail in SCREENSHOT_PLAN.md)

- [ ] 1. Home — services with starting prices + FLAT 50% banner (only if offer live; "(terms apply)", no invented cap)
- [ ] 2. Service price list — items, + Add steppers, running estimate bar
- [ ] 3. Basket — best-saving applied state (basket ≥₹499; XtraSaver or FLAT 50% — whichever saves more) + estimated bill
- [ ] 4. Pickup slot picker — windows within 10 AM–8 PM, bookable 4 days ahead
- [ ] 5. Order timeline — in-progress order
- [ ] 6. Price calculator
- [ ] 7. Stain guide
- [ ] 8. My Orders — delivered sample order + repeat option (Login/OTP screen is the approved swap)

## Specs (official sources — L-08)

- Google Play phone screenshots: min 2, max 8; 320–3840 px; JPEG or 24-bit PNG. Source: https://support.google.com/googleplay/android-developer/answer/9866151?hl=en-GB
- Apple: at least one screenshot for iPhone with Dynamic Island (medium display) — 1179×2556 or 1206×2622 portrait; 1–10 per size; JPEG/PNG, no alpha. Apple scales down for smaller iPhones. iPad 13-inch set required only if the app supports iPad — **not required** (`supportsTablet: false`, M-19). Source: https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications/
- Feature graphic (Play, required): 1024×500 JPG/PNG, no transparency — DONE: `store/assets/feature-graphic-1024x500.png` (HTML source `store/assets-src/feature-graphic.html`), brand green #14432F + cream, real logo.
- App icon (Play): 512×512 PNG ≤1024 KB — DONE: `store/assets/play-icon-512.png` (verified copy of `assets/icon.png`, 512×512, 57.5 KB).
- App icon (Apple): 1024×1024 PNG — PROVISIONAL export at `store/assets/apple-icon-1024.png` (2× upscale of the 512 source; replace with a native ≥1024 source before submission — M-17).

## Capture method

- Final: production build on real devices (Android via closed/internal track; iOS via TestFlight). Preview APK on a real device is acceptable for layout checks only — final store shots come from the production build.
- Provisional only: web-export captures (e.g. `guardian-screenshots/*-393.png`) — label PROVISIONAL, never submit as final.
- Record device, build version, date, and account per shot in `store/assets/screenshots/CAPTURE_LOG.md`.

## Rules

No fake ratings/reviews/counts in screenshots; prices must match the live catalogue; no personal data (use reviewer demo account); no WhatsApp number visible (publish decision pending); status bar clean on every shot.

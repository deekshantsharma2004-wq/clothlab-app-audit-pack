# Store Screenshot Plan — ClothLab (8 phone screenshots)

Play allows min 2, max 8 phone screenshots (320–3840 px, 16:9 or 9:16). Apple requires at least one iPhone screenshot for iPhone with Dynamic Island (medium display) and scales it down for smaller iPhones; iPad screenshots are required only if the app supports iPad. This plan uses 8 shots in the order a new customer should see them. Captions are short overlay/headline texts (target ≤30 chars each; counts computed by script, shown below).

**Status (H-19): NOT-FIXABLE-NOW for capture.** No store-final screenshots exist. Existing captures are web-export 393px shots labelled PROVISIONAL; there are no iOS sets and no `store/assets/screenshots/` folder. Final capture needs a **production build on real devices** (Android phone + iPhone) after the design pick. This plan is updated and ready; capture itself waits for that build.

**iPad decision (M-19):** `ios.supportsTablet` is now `false` in `app.json` (phone-first laundry app, no iPad plan), so **no iPad screenshot set is required**. This is reversible before submission — if iPad support is ever enabled, add the 13-inch iPad set (2064×2752 or 2048×2732) before submitting.

## Capture method (honest labelling)

- **Final (required):** production build (EAS `production` profile — Android AAB installed via internal/closed track, iOS build via TestFlight) on **real devices**, screenshots taken on-device at native resolution. Android set from a real Android phone; iOS set from a real iPhone (Dynamic Island medium display class: 1179×2556 or 1206×2622 portrait; Apple scales down for smaller iPhones).
- **Provisional only:** web-export captures (the `dist/` static build, e.g. `guardian-screenshots/*-393.png`) are for layout review. They are NOT store-final: fonts, status bar, and safe areas differ from the native app. Any screenshot taken this way must be labelled PROVISIONAL in the pack and re-captured from the production build before submission.
- Capture AFTER the founder picks the final design; pilot look is provisional.
- Use the reviewer demo account (see REVIEWER_DEMO_ACCOUNT.md) so no real personal data appears. English UI only.
- Prices visible in screenshots must match the live catalogue on capture day. No fake ratings, reviews, download counts, or user counts anywhere. FLAT 50% banner only if the offer is live at submission, with "(terms apply)" and no invented cap.

## The 8 shots, in order

| # | Screen (route) | What must be visible | Caption (≤30 chars) | Caption chars |
|---|---|---|---|---|
| 1 | Home (`/`) | 6 services with starting prices + free pickup message | Free pickup in Jaipur | 21 |
| 2 | Service price list (`/service/wash-iron`) | Items with per-piece prices, + Add steppers, running estimate bar | Wash & Iron from ₹30 | 20 |
| 3 | Basket (`/basket`) | Best-saving state (basket ≥₹499; XtraSaver or FLAT 50% — whichever saves more) + estimated bill | Best saving auto-applied | 24 |
| 4 | Pickup slots (`/slots`) | Slot windows 10 AM–8 PM, dates up to 4 days ahead | Pick your pickup slot | 21 |
| 5 | Order timeline (`/timeline`) | In-progress order with status steps | Track every order step | 22 |
| 6 | Price calculator (`/calculator`) | Estimate built from items before ordering | Estimate before you order | 25 |
| 7 | Stain guide (`/stain-guide`) | Stain care tips list | Free stain care guide | 21 |
| 8 | My Orders (`/my-orders`) | Delivered sample order + repeat-order option | Repeat in one tap | 17 |

Caption character counts computed by script (Python `len()`) on 2026-12-06; all ≤30. Shot 3 caption updated in L5 to match best-saving-wins truth (was "XtraSaver auto-applied").

Optional swap: Login/OTP screen (`/login`) can replace shot 8 if the store team prefers showing the sign-in flow; My Orders is preferred because it shows real order value.

## Per-shot capture notes

1. **Home** — hero + service cards; ensure "from ₹30" (Wash & Iron) is legible; no other app's branding visible.
2. **Price list** — show at least 4 items with prices; running estimate bar visible at bottom (above any system gesture bar).
3. **Basket** — basket regular total must be ≥₹499 so a best saving shows applied (XtraSaver prices, or FLAT 50% on first 3 orders — whichever saves more; offers never stack); estimated bill lines visible; small-order fee must NOT be showing on this shot (it applies only below ₹198).
4. **Slots** — show 2-hour windows within 10 AM–8 PM and a date 2–4 days ahead selected.
5. **Timeline** — use the seeded in-progress reviewer order; statuses picked up → in cleaning → ready → out for delivery.
6. **Calculator** — a realistic mixed basket estimate (e.g. shirts + bedsheet) with total.
7. **Stain guide** — 3–4 stain entries visible.
8. **My Orders** — seeded delivered order; order code visible; no real customer name/address (demo account data only).

## Device sets required

| Store | Set | Spec (official) | Status |
|---|---|---|---|
| Google Play | Phone (8 shots) | Min 2, max 8; each side 320–3840 px; JPEG or 24-bit PNG | NOT CAPTURED — needs production build + real Android phone |
| Apple | iPhone with Dynamic Island (medium display) | 1179×2556 or 1206×2622 portrait (1–10 shots, JPEG/PNG, no alpha); Apple scales down for smaller iPhones | NOT CAPTURED — needs production iOS build + real iPhone |
| Apple | iPad 13-inch | 2064×2752 or 2048×2732 — only if app supports iPad | NOT REQUIRED — `supportsTablet: false` (M-19) |

## File naming (final captures)

`store/assets/screenshots/android/01-home.png` … `08-my-orders.png`, and `store/assets/screenshots/ios/` with the same numbering (single Dynamic Island medium set; add size subfolders only if extra sets are captured). Keep a `CAPTURE_LOG.md` beside them recording device, build version, date, and account used for each shot.

## Pre-submission checks

- [ ] All 8 shots re-captured from the production build on real devices (no web-export captures in the final set)
- [ ] iOS set captured at Dynamic Island medium size; no alpha channel
- [ ] Every visible price matches the live catalogue (spot-check against `src/data`)
- [ ] No personal data, no real phone numbers, no WhatsApp number visible
- [ ] No ratings/reviews/counts text added in captions or overlays
- [ ] Status bar clean (full battery icon, neutral time) on every shot
- [ ] Feature graphic + icon in `store/assets/` match the brand shown in screenshots

## Official sources (L-08)

- Google Play preview assets: https://support.google.com/googleplay/android-developer/answer/9866151?hl=en-GB
- Apple screenshot specifications: https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications/

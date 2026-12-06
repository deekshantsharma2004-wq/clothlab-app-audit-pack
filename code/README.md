# ClothLab App

New ClothLab customer app (React Native / Expo, TypeScript) — fresh build under the founder's own control, same-ditto to the inspected old ClothLab app plus judged extras. Pilot scaffold: catalogue, pricing logic and core screens. Not yet connected to a live backend, not submitted to any store.

## Catalogue (verified 2026-12-06)

**6 services, 155 items** — extracted from the ClothLab website data (services + offers + public settings only):

| Service | Items | From | Unit |
|---|---|---|---|
| Wash & Iron | 10 | ₹30 | per piece |
| Steam Iron | 15 | ₹15 | per piece |
| Dry Cleaning | 107 | ₹35 | per piece |
| Shoe Cleaning | 3 | ₹300 | per pair |
| Bed & Bath | 9 | ₹85 | per piece |
| Household Cleaning | 11 | ₹50 | per piece |

## Locked pricing rules

- **XtraSaver:** automatic at basket ₹499+ — every line switches to its XtraSaver price.
- **Small-order fee:** ₹30 below ₹198. No hard minimum order.
- **FLAT 50% OFF** on the first 3 orders (cap value is a pending founder decision — not invented in code).
- Offer / XtraSaver / promo **never stack** — whichever saves most applies.
- Slots 10 AM–8 PM, 60-minute lead, book up to 4 days ahead. Jaipur within 20 km. Back in 24–48 hours. Free pickup & delivery.

## Screens (code-complete, NOT live)

Customer: OTP Login · Home (services + offer) · Service price list (+ Add steppers, running estimate bar) · Basket (Step 1 of 3, promo codes) · Pickup slot (Step 2 of 3, five 2-hour windows) · Review / Book Pickup (Step 3 of 3, order code, idempotent) · My Orders · Order Details (timeline, cancel, repeat, final-bill approval toggle) · Account (profile, addresses, data export, account deletion) · Support + Draft Policies · Price Calculator · Stain Guide.
Admin (login-only): orders inbox, accept/reject, final-bill entry, status flow, promo CRUD, toggles, CSV export, audit log.
Partner: assigned pickups/deliveries + count entry.

Payment is Cash/UPI on delivery only. Backend is Supabase-ready (`supabase/schema.sql`) but not connected; the pilot runs on a local store with identical shapes. Store submission pack in `store/`.

## Run locally

```bash
npm install
npx expo start        # scan QR with Expo Go, or press w for web
npm run typecheck     # tsc --noEmit
npm run check         # catalogue counts + pricing boundary checks
```

## Build route (needs founder accounts — not done in this pilot)

- Android APK/AAB + iOS via **EAS cloud** (`eas.json`: `preview` = APK, `production` = AAB/IPA). Local machine has no Java/Android SDK, so local APK builds are not possible.
- Play Store and App Store submissions need the founder's own developer accounts.
- Backend: Supabase-ready (`supabase/schema.sql`, `.env.example`). No live connection, no keys in this repo.

## Brand

Deep green `#14432F` + cream, Plus Jakarta Sans, ClothLab app icon. Package name `in.clothlab.app` is a placeholder pending founder decision (the old app's package belongs to the previous developer).

## Safety

This repo never contains: website secrets, customer accounts, OTPs, orders, or support phone/WhatsApp numbers. `scripts/extract-seed.py` copies only the public catalogue.

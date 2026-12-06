# CODE MAP — ClothLab App (where everything lives)

Code: `code/` folder in this repo (from `git archive HEAD`, tracked files only, 104 files).
Stack: Expo SDK 58 + React Native + TypeScript + Expo Router (file-based routes in `src/app/`).
Checks: `npm run check` = 373 PASS (Guardian-verified 2026-12-06), `tsc --noEmit` PASS, lint clean.

## Folder structure

```
src/app/            Screens (Expo Router — every file = one screen)
  index.tsx         Customer Home (6 services, offer, prices from ₹30)
  service/[slug].tsx  Service price list (155 items across 6 services)
  basket.tsx        Basket (Step 1 of 3, promo codes)
  slots.tsx         Pickup slot picker (Step 2 of 3, five 2-hour windows)
  review.tsx        Review / Book Pickup (Step 3 of 3, order code)
  my-orders.tsx     Customer order list
  order/            Order detail + timeline
  timeline.tsx      5-stage customer timeline
  login.tsx, otp.tsx  Phone OTP login
  account.tsx       Profile, addresses, data export, account deletion
  calculator.tsx    Price calculator (feature-toggle controlled)
  stain-guide.tsx   Stain guide (feature-toggle controlled)
  support.tsx       Support screen
  legal.tsx         Legal pages (Terms / Privacy / Refund — neutral wording)
  admin.tsx         Admin entry (login-only)
  partner.tsx       Partner (pickup/delivery staff) screens
src/components/     Shared UI (ui.tsx) + admin components + settings.ts (toggles)
src/context/        App state providers (auth, store)
src/data/           Catalogue data (155 items, prices — LOCKED, never edit without founder)
src/lib/            All business logic (see below)
src/theme.ts        Brand tokens (green #14432F + cream, Plus Jakarta Sans)
supabase/           Backend-ready SQL: schema.sql (15 tables, RLS), order_rpc.sql (server price recompute), REVIEWER_PLAN.md
scripts/            Check suite (catalogue counts, pricing boundaries, OTP lifecycle, leak-test.mjs)
store/              Play/App Store submission pack (Data Safety, privacy labels, listing copy, legal drafts)
assets/             App icons/splash (PNGs are local-only, excluded from GitHub snapshot push)
eas.json            Build profiles: preview (APK), pilot (APK + test OTP), production (AAB/IPA)
app.json            Expo config (package placeholder in.clothlab.app)
```

## Where the logic lives

| Concern | File | What it does |
|---|---|---|
| Pricing engine | `src/lib/pricing.ts` | XtraSaver ≥₹499 (`XTRA_THRESHOLD=499`), small-order fee ₹30 below ₹198 (`SMALL_ORDER_THRESHOLD=198`, `SMALL_ORDER_FEE=30`), FLAT 50% first-3 orders (cap = config `flat50CapRupees`, default `null` = no cap, founder decision pending — never invented), offer/XtraSaver/promo never stack, best saving wins, tie → XtraSaver |
| Catalogue | `src/data/` (catalogue.json) | 6 services / 155 items exactly (10+15+107+3+9+11); per-piece except Shoe per-pair, Carpet per sq ft; NO per-kg; basket key = slug\|group\|item\|variant (238/238 unique) |
| OTP login | `src/lib/otp.ts` + `securityCore.ts` + `smsProvider.ts` | 6-digit, HMAC-hashed, 10-min expiry, 5 attempts, 30s resend cooldown, 5/hr phone + 10/hr IP caps, 90-day multi-session; production without SMS provider REFUSES login (fail-closed); test code only in pilot/dev builds |
| Orders | `src/lib/orders.ts` + `orderContract.ts` | Client sends item keys + qty ONLY; server recomputes prices from catalogue (`supabase/order_rpc.sql`); order codes CSPRNG (expo-crypto); 7-stage admin flow, 5-stage customer timeline |
| Two-way sync | `src/lib/sync.ts` | `SyncAdapter` interface; `LocalAdapter` active now (honest badge "Local only — backend not connected"); `SupabaseAdapter` speaks the real RPC contract but stays inert until configured; conflict rule: money server-wins, else last-write-wins |
| Slots | `src/lib/slots.ts` | Five 2-hour windows 10 AM–8 PM, 60-min lead, book 4 days ahead, IST-correct via Intl |
| Local store | `src/lib/store.ts` | AsyncStorage pilot store with Supabase-identical shapes; production swaps this layer for Supabase |
| Supabase client | `src/lib/supabase.ts` | Role trusted from `app_metadata` ONLY (never user-editable `user_metadata`); unconfigured = local mode |
| Config/gates | `src/lib/config.ts` | Pilot test-OTP triple gate (__DEV__ + env flag + non-production); production env pin in eas.json |
| Feature toggles | `src/components/settings.ts` | Toggle OFF = feature fully absent (no HTML/link/sitemap trace); malformed settings → safe default ON |
| Admin | `src/app/admin.tsx` + `src/components/admin/` | Accept/Reject (reject needs reason), full client detail, final-bill entry, promo CRUD, toggles, CSV export (masked + sanitised), audit log, Social & Automation connect-ready cards |
| Types | `src/lib/types.ts` | Shared TypeScript types (Order, Customer, Promo, …) |

## What is NOT in the code folder (by design)

- `credentials.json`, `credentials/` (Android keystore) — secrets, gitignored, never shared
- `builds/*.apk` — built binaries (delivered separately)
- `node_modules/`, `dist/`, `.tmp-eas/` — generated/dependency folders
- No API keys anywhere: backend/SMS/social are NOT connected yet (see PROJECT_DETAILS.md connect table)

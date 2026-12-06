# STATUS — ClothLab New App (Code-Complete, NOT Live)

Updated: 2026-12-06 (Premium brand round: lint 0, timeline/empty-state polish, store pack complete, schema hardening, Lane D HIGH fixes H1/H2/H3+M1/M2/M7/M9)

## Code-complete (NOT live — backend/SMS not connected, no store submission)
- **Customer app:** OTP login (6-digit, 10-min, 5 attempts, 30s cooldown, 5/hr cap, 90-day multi-session; test mode non-production only, production without provider refuses), profile + saved addresses, PIN service-area check (configurable list, founder-open), Home/Services/155-item price lists with search, basket with server-side recompute, XtraSaver ≥₹499, small fee ₹30 <₹198, promo codes (admin-created), FLAT 50% first-3 (cancelled never consume, offer gate + date window, never stack), 2-hour slot windows 10–8 / 60-min lead / 4 days, Review → Book Pickup → order code, My Orders + full timeline, final-bill approval toggle (default OFF, founder decision pending), cancel rules, 1-tap repeat, Cash/UPI on delivery only, support + draft legal screens, account deletion + data export, "never share OTP/UPI PIN/CVV" warning.
- **Admin:** login-only operations — orders inbox accept/reject, final-bill entry, status flow, partner assign, promo CRUD, feature/offer/final-bill toggles, customer CSV export, audit log. Pilot local admin session; production = server auth + 2FA-ready schema.
- **Partner:** assigned pickups/deliveries + count entry + mark delivered.
- **Backend:** full `supabase/schema.sql` (users, addresses, catalogue, orders, order_lines snapshots, promos, redemptions, hashed OTPs, sessions, admin, audit) + RLS policies + `scripts/leak-test.mjs` harness (PLAN-ONLY until it passes on the founder's connected project; refuses unconfigured). NO live connection, NO keys.
- **Store pack:** `store/` — Play Data Safety, Apple labels, reviewer demo plan, permissions, screenshots, signing/closed-test notes, legal drafts pointer. NO submission.
- **Checks:** `npm run check` ALL PASS (counts 155 triple-match, pricing boundaries + promo tie-break, OTP lifecycle, idempotency, past-slot, offer-cancelled, leak scoping, protected routes, basket-key 238/238 + admin gate + IST slots regression). `tsc --noEmit` PASS. Web export PASS; 393px screenshots in `guardian-screenshots/`.

## GitHub — LIVE private repo (2026-12-06)
Private repo the owner's private GitHub repo `clothlab-app` (private confirmed) — snapshot pushed + read-back verified, current commit `e43d684d2092ecae18a9c062aa5f2a559267fab4` (secret-scan clean; 6 PNG icons excluded by snapshot method, local-only in `assets/`, travel via EAS build upload). Sync record: `~/workspace/clothlab-app.muse-github-snapshot-sync.json`. Premium UI polish + lint cleanup round in progress locally (not yet pushed — coordinator is single deployer).

## Founder gates (nothing live until these)
Expo account (EAS APK) · Play Console $25 · Apple Developer $99/yr · Supabase account · SMS provider + India DLT (paid) · clothlab.in privacy URL · legal keep/remove + grievance officer · FLAT 50% cap · WhatsApp publish · final-bill approval rule · PIN list · final package name · design pick.

## Honest state
Code-complete (NOT live). NOT production-working until backend + SMS are connected and the app is user-tested on a real phone. Premium round: checks 92 PASS, tsc PASS, lint 0 errors. Fresh Guardian re-check pending after premium round — do not treat as final done. Lane D user-test: premium-round/USER_TEST_REPORT.md (HIGH H1/H2/H3 fixed by coordinator + regression scripts/check-premium-fixes.mjs; remaining MED/LOW listed there).

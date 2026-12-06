# ClothLab App — User-Test Report (Lane D, Personas)

**Date:** 2026-12-06 · **Test surface:** Expo SDK 58 web export at 393 px (iPhone 15 width), headless Chromium — **not a real phone**. Real-phone testing remains a later founder gate; native-only behaviour (SMS delivery, keyboards, Safari chrome, app-kill persistence) is **UNVERIFIED** here.
**Code tested:** snapshot copy in `/tmp/clothlab-usertest` (source mtimes 2026-12-06 08:17 UTC). Lane A edited 14 files in the real tree *after* this snapshot (basket, review, admin, partner, slots, orders, theme, …). **Every defect below must be re-checked against Lane A's merged code** — Lane A may already have fixed or moved some of them.
**Method:** `service_booking_audit` skill applied — past-slot/double-book, status transitions incl. cancel/reopen, offer slot freed on cancel, hand-rebuilt money math, price-tamper recompute, demo-vs-prod OTP refusal. Two layers: (1) logic tests against the *actual* transpiled `src/lib` code (57 PASS / 1 FAIL — the FAIL is defect L2) plus the repo's own `npm run check` (all PASS) and `tsc --noEmit` (PASS); (2) full UI flows driven in the web export (production export for customer/partner; dev server with pilot-admin ON for the admin flow, because the production export correctly locks admin).
**Harness notes (honest):** `/tmp` is a 512 MB tmpfs — a fresh `npm install` there ran out of space and corrupted 13 `package.json` files, so dependencies were copied from the real tree's identical lockfile install to `/dev/shm` and symlinked (source copy stayed isolated; Lane A edits never touched the test copy). Direct deep-links needed a clean-URL static server (Vercel-equivalent). Where the UI cannot reach a state (4th order, partner/admin orders, promos), records were seeded into the app's own local store in the app's own shapes — each seeding is stated in the steps. Test OTP mode only; fictional numbers only; no live backend/SMS touched; no app code edited.

## Per-persona verdicts

| Persona | Verdict | Summary |
|---|---|---|
| 1 · First-time customer | **PASS with defects** | Full flow works: OTP login → browse/search → basket → slot → review → booked (CL000001) → timeline. Confusions: first-3 offer needs a manual toggle the customer must discover (H1), basket shows two savings at once (M2), confirmation drops the delivery date (L5), test code sits in the web URL (M3). |
| 2 · Price-sensitive | **Math PASS, display FAIL** | Every hand-checked total matched (₹198 exact, ₹168→₹198 with fee, ₹499→₹320 XtraSaver, offer ₹249, promo40 ₹299, promo10 loses to XtraSaver, fee after saving, rounding). But the summary lists *both* savings while deducting one (M2), and the offer itself is toggle-trusted (H1). |
| 3 · Repeat customer | **PARTIAL** | Repeat-order, saved-address prefill, cancel all work. Offer *counting* logic is correct (cancelled frees a slot, positional restamp — logic-proven), but the UI toggle overrides it at booking (H1, proven on a 4th order). |
| 4 · Admin | **PARTIAL** | Production export correctly locked (no pilot button). In dev pilot: inbox, accept, final-bill entry, full 7-status walk with history, reject→cancelled (terminal, no reopen — correct), CSV export, audit log all work. But all 5 settings toggles are dead (H3) and promo management is add-only with duplicates allowed (M4). |
| 5 · Partner | **Works, FAILS security** | Assigned list, count entry (→ picked-up + final bill), mark-delivered all work. But the pilot shortcut ships ungated in the production build (H2) and any partner session sees every confirmed/ready order with phone + address (M9). |

**Overall: NOT ready for a tester APK until H1 + H2 are fixed** (money integrity + access control). H3 must be fixed before anyone relies on admin settings. Everything else can ride with the known founder gates (Supabase, SMS/DLT, store accounts, real-phone test).

## Defects — HIGH (money / security / blocker)

### H1 · First-3 offer is a customer-controlled toggle; booking saves the toggled estimate
- **Repeat:** Log in → build any basket → in Basket, switch ON "This is one of my first 3 orders" → book. Repeat as a customer who already has 3 live orders (seeded 2 delivered + 1 real in this test).
- **Expected:** Estimate recomputed from real eligibility at booking; 4th order pays full (₹130 in the test basket: ₹100 + ₹30 fee), saving label "No saving applied".
- **Actual:** 4th order saved with `offerFirst3=false` (eligibility computed correctly) **but** `savingLabel="FLAT 50% OFF (first 3 orders) applied"` and `estimatedTotal=₹80` (halved). A genuine first-3 customer who never touches the toggle also gets the full-price estimate. `estimateForOrder()` exists in `orders.ts` with zero callers; `review.tsx` saves `totals` from basket context (toggle-driven) and uses eligibility only for the flag. Promo % is likewise taken from basket state, not revalidated at booking.
- **Evidence:** `p3-02-fourth-basket-toggle-on.png`, `p3-03-fourth-booked.png`, store dump in driver log.
- **Fix direction:** Recompute totals at booking from `computeOfferEligibility` + store-validated promo; remove the customer toggle (show eligibility as information, not a switch).

### H2 · Partner pilot shortcut ships in the production build
- **Repeat:** Open `/partner` in the production web export (no login) → tap "Continue as Partner (Pilot)".
- **Expected:** Same triple gate as admin (`__DEV__` + `EXPO_PUBLIC_PILOT_ADMIN=1` + non-production), or real partner auth.
- **Actual:** Button always rendered (`partner.tsx` never imports `pilotAdminEnabled`). One tap creates a partner session that lists all confirmed/ready orders with customer phone + address, accepts counted final bills, and marks deliveries. Admin's equivalent button is correctly absent in the same export (`p4-01` vs `p5-01`).
- **Evidence:** `p5-01-partner-gate-prod.png`, `p5-02…p5-04`.
- **Fix direction:** Gate identically to admin now; real auth + per-partner assignment before any live data.

### H3 · All five admin settings toggles are dead
- **Repeat:** Admin (dev pilot) → switch "Price Calculator" OFF → open Home.
- **Expected:** Calculator card hidden; likewise Offer Active OFF closes the offer gate, final-bill-approval ON shows the approval card.
- **Actual:** Home still shows Price Calculator (`p4-11`). Toggles write `cl_settings`; the only reader is admin itself. Offer gate reads static `config.offerActive`; approval UI reads static `config.finalBillApprovalRequired`; tools render unconditionally.
- **Evidence:** `p4-10-admin-csv.png` (toggles), `p4-11-home-after-calc-off.png`, grep: `getSettings` has one caller.
- **Fix direction:** Read settings (or move these to config/env) in Home, `offerGateOpen`, and order detail — one source of truth.

## Defects — MED

- **M1 · Past/stale slot can be booked.** Slot validity is only enforced when the slot list is generated; Review checks `slot != null` only and `saveOrder` never revalidates. Proven with a fake clock: picked today 10 AM at 09:00 IST, advanced to 11:30 IST, booking succeeded (`stale-slot-booked.png`, pickup 2026-12-06 10 AM). `isValidPickupSlot` also has no +4-day cap (UI generates +4 d only). Expected: booking rejects a slot whose start is <60 min away / in the past.
- **M2 · Basket lists two savings, deducts one.** At ₹499 with the offer toggle ON, the summary shows "XtraSaver saving −₹179" *and* "First-3-orders saving −₹250" above a ₹249 total — the visible lines sum to ₹70. The "Applied saving" row names the winner, but the arithmetic looks broken to exactly the price-sensitive customer it must convince (`p2-02-basket-499-offer.png`). Expected: show only the applied saving (others as "would save ₹X" text, not deduction rows).
- **M3 · OTP test code travels in the URL.** Login pushes `testCode` as a router param → `/otp?phone=9876501234&testCode=160156` on web (history/logs), against `otp.ts`'s own "never put in a URL" rule. Test-mode only (SMS mode passes empty), but test builds are what testers will run. Expected: in-memory handoff, never a param.
- **M4 · Promo management is add-only and allows duplicates.** No deactivate/edit/delete control despite the `active` flag; adding `WELCOME10` twice (10%, then 25%) stores both — basket `find()` uses the first, so the newer rate is silently ignored (plus a React duplicate-key warning, `p4-10`). Expected: unique code (upsert), active toggle, delete.
- **M5 · Service-area check accepts anything.** `serviceablePins` is empty (founder list pending — documented), so `isServiceablePin` returns true for every PIN including Delhi `110001`, `123`, and empty; PIN format is unvalidated. The UI promises "Jaipur within 20 km" while booking accepts out-of-area orders. Expected: at minimum 6-digit format + founder PIN list before live orders.
- **M6 · "Download my data (export)" delivers no file.** It calls `Alert.alert` with a 1500-char truncated JSON preview — a no-op on the web export (no dialog captured) and only a preview on native. Expected: real file/share-sheet export (store requirement).
- **M7 · Offer-gate date uses UTC in Review.** `review.tsx:73` uses `toISOString().slice(0,10)` while slots were fixed to IST — near IST midnight the gate window (and `offerExcluded` stamping) is off by up to 5.5 hours.
- **M8 · Status/final-bill guards are UI-only.** Admin "Save Final Bill" is offered on `new` and even `cancelled` orders (sets `finalTotal` on a dead order); `store.updateOrder` accepts any patch (partner count forces `picked-up`). Acceptable for a single-device pilot only if production enforces transitions server-side — currently nothing does.
- **M9 · Partner sees unassigned orders' PII.** Partner list = `partnerId='partner-1'` **or any** `confirmed`/`ready` order, with full phone + address. Combined with H2, any visitor can harvest customer contact data from a production build.

## Defects — LOW

- **L1** `paymentMethod` is hardcoded `upi-on-delivery` — no Cash/UPI choice; cash orders will be misrecorded.
- **L2** Resolver silently truncates fractional qty (`1.5 → 1`, `Math.trunc` before the integer check) instead of rejecting. Unreachable from the stepper UI; API-only. (The 1 FAIL in the 58 logic checks.)
- **L3** Stepper qty is uncapped in the UI; qty >99 reaches Review and fails at booking with the resolver error — a dead end instead of a cap at 99.
- **L4** Price-list search matches item names only — variant names ("Heavy") and group names return "No items match your search" for items that exist (`x-06`).
- **L5** Booking confirmation loses the delivery date ("24–48 hours" generic) because `clear()` nulls the slot before the placed view reads it; Review had shown the exact date.
- **L6** Duplicated headers: "Step 1 of 3" appears in both nav bar and content (all 3 steps); "ClothLab" in nav + hero.
- **L7** Repeat-order restores snapshot prices and resets the offer toggle OFF; if catalogue prices changed since, basket estimate uses stale prices until booking recomputes lines (estimate can then disagree with lines).
- **L8** Login phone field `maxLength=13` truncates the spaced format "+91 98765 43210" (15 chars); unspaced +91 works.
- **L9** No per-slot capacity or booking-velocity limit in the pilot (unlimited orders per 2-hour window; rapid repeat bookings unrestricted). Production needs ops caps/abuse limits.
- **L10** Typing an invalid promo wipes a previously applied valid promo.
- **L11** No reschedule anywhere (customer or admin) — cancel + rebook only. No order-delete UI (soft-delete flag exists but is unreachable). Both noted against the audit skill's transition checklist.
- **L12** Basket is in-memory only — reload/app-kill loses the basket (observed on web reload; same on native by construction).

## What passed (verified, not assumed)

- Catalogue integrity: 6 services / 155 items / 238 priced entries, unique basket keys 238/238, Kids T-shirt ₹90 vs Women ₹100 distinct, Wash & Iron ₹30 (no ₹29, no per-kg) — repo checks + logic tests.
- Money math: ₹198 exact → no fee; ₹168 → +₹30 fee → ₹198; ₹499 → XtraSaver ₹320; offer (₹250) beats XtraSaver (₹179) → ₹249; promo 40% (₹200) wins → ₹299; promo 10% loses → ₹320; tie-break XtraSaver > promo > offer; fee applies *after* saving (₹300 offer → ₹150 + ₹30 = ₹180); rounding ₹39 → saving ₹20. All hand-rebuilt from catalogue prices and matched in logic tests **and** on-screen.
- Price tamper: resolver takes key+qty only; injected price fields ignored; unknown key rejects the whole basket; qty 0/−1/100/NaN rejected, 99 accepted.
- Offer counting (logic layer): cancelled orders never consume a first-3 slot; deleted/`offerExcluded` never count; positional restamp promotes the 4th placed order when #2 is cancelled. (The defect is the UI toggle bypassing this, H1.)
- Slots (IST): 09:00 IST → 10 AM slot included (lead = 60); 09:01 → excluded; 09:30 → today starts 12 PM (UI + clock screenshot); 01:00 IST → date rolls to the IST day, 25 slots; 18:30 IST → no slots today. Outside-hours labels and past dates rejected by `isValidPickupSlot`.
- OTP: 6-digit, 10-min expiry, 5-attempt lock (UI-proven: 5th wrong → locked, correct code then refused), 30 s resend cooldown (UI countdown), 5 sends/hour cap, single-use, +91/0-prefix normalization to one account key; **production without provider refuses login**; SMS mode never returns the code; pilot-admin triple gate (ON only dev+flag+non-prod, OFF in production even with flag+dev).
- Double-tap "Book Pickup" → exactly 1 order (idempotency key + busy-disable), UI-proven.
- Leak scoping: customer B opening customer A's order URL → "Order not found"; B's My Orders empty. Account deletion removes profile/addresses/sessions, retains order records as documented.
- Admin (dev pilot): accept → confirmed; final bill ₹115 → picked-up; walk processing → ready → out-for-delivery → delivered with full history; reject → cancelled (terminal; no reopen/backward/delete controls — correct); CSV export `phone,name,orders`; audit log entries written.
- Partner: count entry → picked-up + final bill; mark-delivered from ready; `new` orders correctly hidden.
- Empty states: basket, My Orders, admin inbox, partner list all have proper copy. Saved-address prefill on Review works. Legal screens honestly marked DRAFT; support shows no fake-live claims.

## Web-export limits vs real defects

Real defects (will reproduce on device): H1–H3, M1–M5, M7–M9, L1–L5, L7–L11 — all are code-level, not web artefacts. Web-only/harness items, **not** counted as defects: clean-URL 404s before the SPA server (harness), basket-bar anchor reporting a 0×0 box to the driver while rendering correctly on screen, dev-mode React key-warning toast (the duplicate-promo data bug underneath it *is* M4), Alert-based export being a no-op specifically on web (M6 still counts: native only previews, never downloads). **UNVERIFIED** (needs founder gates): real SMS/DLT delivery, Supabase RLS/leak test (harness is plan-only, exits 2 unconfigured), cross-device sessions, EAS/store builds, real-phone Safari/Chrome behaviour, performance on low-end Android.

## Screenshots (53, all at 393 px, own-eyes verified)

Directory: `premium-round/usertest-screenshots/`
Key evidence: `p1-01-home.png` · `p1-03-otp.png` + `p1-03b-wrong-otp.png` · `otp-locked.png` · `p1-06-service-washiron.png` · `p1-08-basket.png` · `p2-01-basket-499-xtra.png` · `p2-02-basket-499-offer.png` (M2) · `p2-05-basket-198.png` · `p2-06-basket-168-fee.png` · `p1-10-slots.png` · `slots-clock-0930ist.png` · `stale-slot-booked.png` (M1) · `p1-11-review.png` · `p1-12-booked.png` · `p1-13-order-detail.png` · `p3-03-fourth-booked.png` (H1) · `p3-04-cancelled.png` · `p4-01-admin-restricted-prod.png` vs `p5-01-partner-gate-prod.png` (H2) · `p4-04-admin-inbox.png` · `p4-06-admin-picked-up.png` · `p4-07-admin-delivered.png` · `p4-08-admin-rejected.png` · `p4-09-admin-promos.png` (M4) · `p4-10-admin-csv.png` · `p4-11-home-after-calc-off.png` (H3) · `p5-02-partner-list.png` · `x-08-leak-order-b.png`, plus tools/legal/empty-state shots (`x-01…x-07`, `p2-07`, `p1-05`).

## Recommended fix order

1. **H1** — recompute at booking; remove customer offer toggle. 2. **H2** — gate partner pilot like admin. 3. **H3** — wire admin settings to their consumers. 4. **M1** — revalidate slot at booking. 5. **M2** — single applied-saving display. Then M3–M9, then LOWs. Re-run this persona suite on Lane A's merged code + a real phone before any tester APK.

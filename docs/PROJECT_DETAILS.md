# PROJECT DETAILS — ClothLab New App (complete brief)

Prepared 2026-12-06 for an external full audit. Every fact below is traceable to a source
file in this pack or in the `code/` folder (cited as `[source: filename]`). Anything not verified
is marked **UNVERIFIED** with the step that would verify it.

---

## 1. What we are building, why, for whom

- **What:** A brand-new customer mobile app for **ClothLab**, a laundry service in Jaipur
  (home pickup & delivery of wash/iron/dry-cleaning/shoe-cleaning etc.), plus an Admin
  operations panel and a Partner (pickup/delivery staff) role — all in one Expo/React
  Native codebase. `[source: README.md]`
- **Why:** The old ClothLab app was built by an outside developer (BinaryCoders); its code
  and store listing are not under the founder's control. The founder ordered a fresh build
  under his own control, "same-ditto" to the old app's services/prices/logic plus judged
  extras, fully personalised to the ClothLab brand. `[source: DECISIONS.md]`
- **For whom:** (1) Customers in Jaipur (within 20 km) booking laundry pickup from home;
  (2) the founder/operator running daily orders from the Admin panel; (3) pickup/delivery
  partners doing counting and delivery. `[source: README.md, STATUS.md]`
- **Target/aim:** A premium, Play-Store-grade brand app that can be deployed directly once
  the founder connects his own accounts (backend, SMS, store accounts). Code-complete and
  deploy-ready is the current honest state — **not live yet** (see §9).
  `[source: STATUS.md]`

## 2. The catalogue (locked truth)

**6 services, 155 items exactly** — extracted from the ClothLab website data and re-counted
multiple times (triple-match check in the test suite). `[source: README.md, src/data/]`

| Service | Items | From | Unit |
|---|---|---|---|
| Wash & Iron | 10 | ₹30 | per piece |
| Steam Iron | 15 | ₹15 | per piece |
| Dry Cleaning | 107 | ₹35 | per piece |
| Shoe Cleaning | 3 | ₹300 | per pair |
| Bed & Bath | 9 | ₹85 | per piece |
| Household Cleaning | 11 | ₹50 | per piece (Carpet per sq ft) |

- NO per-kg pricing anywhere. No "Wash & Fold", no Express, no packs, no wallet — these
  do not exist in the real service and were never invented. `[source: MISTAKES.md #4]`
- Wash & Iron is ₹30 — ₹29 is banned there. Note: 5 entries elsewhere have an XtraSaver
  price of ₹29 (Dress, Vest, Chair Cover, Table Mat + Sweater Half variant) — whether the
  ₹29 ban covers those too is a **founder decision still pending**; they are untouched.
  `[source: audit-2026-12-06/FIX_REPORT.md, Guardian re-check 2026-12-06]`
- 16 items have no XtraSaver price yet — founder to provide; left blank, never invented.
- Basket identity key = `slug|group|item|variant` — 238/238 unique (grouped Dry Cleaning
  items like Kids ₹90 vs Women ₹100 stay distinct). `[source: src/lib/pricing.ts, check suite]`

## 3. Pricing algorithm (exact logic)

Source: `src/lib/pricing.ts` (constants verified in code).

1. **Regular total** = sum of (item regular price × qty).
2. **XtraSaver:** if regular total ≥ **₹499** (`XTRA_THRESHOLD`), every line switches to
   its XtraSaver price automatically. No code needed.
3. **FLAT 50% OFF** on the customer's **first 3 orders** (cancelled orders never consume a
   slot). The rupee **cap is a config value `flat50CapRupees`, default `null` = no cap —
   founder decision pending, never invented** (audit finding H-18).
4. **Promo codes:** admin-created, percent validated 1–90, date windows enforced
   (expired/not-started promos rejected — fixed in Admin v2 round).
5. **Never stack:** offer vs XtraSaver vs promo — whichever saves the most applies;
   tie-break order: XtraSaver > promo > offer. `[source: DECISIONS.md]`
6. **Small-order fee:** ₹30 when the post-saving amount is below ₹198
   (`SMALL_ORDER_THRESHOLD=198`, `SMALL_ORDER_FEE=30`). No hard minimum order.
7. **Single-source total:** the total shown on the Review screen and the total saved on
   the order both come from the same `estimateForOrder` computation (audit finding H-01
   fixed — display can never silently differ from saved total).
8. **Server recompute:** the client sends only item keys + quantities; prices are always
   recomputed from the catalogue (`orderContract.ts` + `supabase/order_rpc.sql`
   `create_order`). A tampered client cannot create a ₹0/₹1 order once the backend is
   connected (audit finding C-03 fixed connect-ready). `[source: FIX_REPORT.md]`
9. **Payment:** Cash/UPI **on delivery only**. No advance payment, no card data ever.
   Final bill is confirmed at pickup after counting the clothes. `[source: DECISIONS.md]`

Boundary tests in the check suite cover ₹498/₹499, ₹197/₹198, promo tie-breaks, etc.

## 4. Order flow (7 stages admin / 5 stages customer)

Admin stages: **Order Placed → Pickup Scheduled → Picked Up & Counted → Cleaning →
Ready → Out for Delivery → Delivered**. The customer timeline shows 5 friendly stages:
Pickup Booked → Picked Up → Cleaning → Ready → Delivered. `[source: BUILD_REPORT.md]`

- Slots: five 2-hour windows, **10 AM–8 PM**, 60-minute minimum lead, book up to 4 days
  ahead, IST-correct. `[source: src/lib/slots.ts]`
- Service area: Jaipur within 20 km; delivery back in 24–48 hours; free pickup & delivery.
- Admin must **Accept** a new order (or Reject with a written reason — reject without a
  reason is blocked in code). Double-accept is blocked (stale-version guard).
- Final-bill entry by admin at pickup counting; an optional customer-approval toggle for
  the final bill exists (default OFF — founder decision pending).
- Cancel rules, 1-tap repeat order, order codes are CSPRNG-generated (expo-crypto).

## 5. Login / OTP (exact specs)

Source: `src/lib/otp.ts`, `src/lib/securityCore.ts`.

- 6-digit code, HMAC-hashed at rest, **10-minute expiry**, **5 attempts** max,
  **30-second** resend cooldown, rate caps **5/hour per phone + 10/hour per IP** + global cap.
- Sessions: 90-day, multi-session (a fresh login does NOT kill older sessions — founder
  decision 2026-11-20).
- **Fail-closed:** a production build without an SMS provider **refuses login** — it never
  falls back to showing a test code (audit CRITICAL C-01 fixed). Test code appears only in
  pilot/dev builds behind a triple gate (__DEV__ + env flag + non-production).
- Real SMS needs a paid provider (MSG91 planned) + India DLT registration — not connected
  yet. `[source: CONNECT_READY_PLAN.md §4]`
- Admin/partner roles will be server-issued (Supabase Auth); role is trusted from
  `app_metadata` ONLY (never user-editable `user_metadata`) — fixed after Guardian review.
  Forged local admin sessions are deleted on restore when no backend is configured
  (audit CRITICAL C-04 fixed). `[source: FIX_REPORT.md]`

## 6. Two-way sync design (connect-ready)

Source: `src/lib/sync.ts`.

- One `SyncAdapter` interface; `LocalAdapter` is active today (app runs on-device with an
  honest badge "Local only — backend not connected").
- `SupabaseAdapter` already speaks the real server contract (RPC create_order etc.) but
  stays inert until the backend is configured — it cannot fire without config + token.
- Admin UI is wired through the sync APIs, so an admin status change reflects in the
  customer view model and vice versa (round-trip verified in checks).
- Conflict rule: money fields server-wins; everything else last-write-wins.
- At connect time the live RLS leak-test (`scripts/leak-test.mjs`, currently plan-only,
  exits 2 when unconfigured) must pass on the founder's project before go-live.

## 7. Features by role (built / how managed)

### Customer
OTP login · profile + saved addresses · PIN service-area check (configurable list,
founder-open) · Home with 6 services · full 155-item price lists with search · basket
with promo codes · slot booking · Review → Book Pickup with order code · My Orders +
timeline · cancel · 1-tap repeat · final-bill approval (toggle, default OFF) · Price
Calculator + Stain Guide (toggle-controlled) · Support · legal pages · account deletion +
data export · "never share OTP/UPI PIN/CVV" warning. `[source: STATUS.md]`

### Admin (Option 3 "Warm Boutique", rebuilt 2026-12-06)
Dashboard (today's orders, pending pickups, pipeline stage chips, slots) · Orders inbox
with Accept/Reject (reason required) · order detail with full client detail + final-bill
entry + partner assign · Invoices · Contacts (masked phones, CSV export) · Reports
(service-wise revenue, repeat customers — real local data, honest empty states) · Manage:
155-item price list (care-label cards), slots, promo CRUD, feature toggles, audit log ·
Social & Automation section (Meta/WhatsApp/LinkedIn connect-ready cards) · collapsible
sidebar (icon rail on laptop, drawer on phone, state remembered).
`[source: admin-design-round-2026-12-06/BUILD_REPORT.md]`

### Partner
Assigned pickups/deliveries list, clothes count entry at pickup, mark delivered.
(One hardcoded "partner-1" pilot identity exists, honestly labelled — real partner
accounts come with Supabase Auth.) `[source: STATUS.md, Guardian re-check]`

### How it is managed day-to-day (operations)
Founder opens Admin → sees new orders in "Needs accept" → Accept (or Reject with reason)
→ partner picks up and counts → admin enters final bill → status moves through Cleaning →
Ready → Out for Delivery → Delivered → customer pays Cash/UPI on delivery. Promo codes,
prices, slots and feature toggles are all managed from Admin without a developer.
Until the backend connects, all of this runs on one device (pilot) — orders do not leave
the customer's phone yet. `[source: BUILD_REPORT.md, FIX_REPORT.md]`

## 8. Rules we never break (locked)

- **Prices are locked.** No price changes without the founder. Wash & Iron ₹30 (₹29 banned
  there). `[source: DECISIONS.md]`
- **No fake-live.** Anything not connected (backend, SMS, social, payment) is labelled
  "Setup pending / not connected" in the UI. No fake reviews/ratings/numbers anywhere.
- **Real assets only.** No AI-generated or stock lookalike product images; no invented
  service artwork (Steam Iron has no artwork in the old app, so none was fabricated).
  `[source: MISTAKES.md #9]`
- **Feature toggle OFF = fully absent.** No dead links, no empty gaps; malformed settings
  fall back to safe default ON. `[source: src/components/settings.ts]`
- **Professional English UI** on all product surfaces.
- **No secrets in code/repo.** The support WhatsApp number is never hardcoded (publish
  decision pending since 2026-11-20); keystore/credentials are gitignored and excluded
  from this pack.
- **Old developer's package name not reused** — placeholder `in.clothlab.app`, founder to
  confirm final. `[source: DECISIONS.md]`

## 9. Current status — what is live and what is NOT

**Done (verified):** full app code-complete; 373 automated checks PASS; TypeScript + lint
clean; catalogue 155 exact with zero price changes; pilot APK v2 built via EAS cloud
(build `1dd921e9`, 2026-12-06 22:18 IST) and delivered to the founder for Android device
testing; independent Guardian audits passed (PASS-WITH-FIXES, no veto).
`[source: BUILD_REPORT.md, Guardian verdicts 2026-12-06]`

**NOT live yet (honest):**
- Backend (Supabase) — schema + RPC + RLS ready in `supabase/`, **not connected**; orders
  currently stay on the customer's device.
- SMS/OTP delivery — no provider connected; production login refuses by design until then.
- Social/automation (Meta FB/IG, WhatsApp official API, LinkedIn) — connect-ready cards
  only, nothing live.
- Store submission — no Play/Apple developer accounts yet; nothing submitted.
- clothlab.in privacy/account-deletion URLs — not live (store gate).
- Real-phone user test on an Android device — pending founder/trusted tester.
  **UNVERIFIED until then:** native rendering details (Switch, safe-area, logged-in
  states) — web screenshots verify layout only.

### Connect table (what to connect → what becomes automatic)

| Connect this | Then this becomes automatic |
|---|---|
| Supabase project (founder account) → run `schema.sql` + `order_rpc.sql` + catalogue seed → run leak-test | Orders go to server and reach the founder; server price recompute (₹0-order impossible); RLS leak-test gate |
| Supabase Auth (admin/partner users with role claims) | Server-issued admin/partner login; forged local admin impossible; 2FA option |
| MSG91 account + DLT registration + server OTP endpoint | Real SMS OTP; production login unblocks (until then production login refuses — by design) |
| Play Console ($25) + Apple Developer ($99/yr) accounts | Production AAB/IPA builds, closed test (12 testers × 14 days for new personal Play accounts), store submission |
| clothlab.in privacy + account-deletion pages | Store privacy gate opens (URLs already config-driven in app.json) |
| Meta Business (FB Page + Instagram linked) | Scheduled posts from one place; analytics in Admin (₹0; own Page needs no App Review) |
| WhatsApp Cloud API (Meta Business + WABA + number) | Automatic order-status WhatsApp messages after customer opt-in (Utility ₹0.115/msg, Marketing ₹0.8631/msg + GST — rates **UNVERIFIED**, Meta pricing page returned 403 on 2026-12-06; re-verify at activation) |
| LinkedIn Company Page | Manual posts only; honest note: low lead value for a Jaipur laundry |

`[source: FIX_REPORT.md connect table; CONNECT_READY_PLAN.md §§3–7]`
Recommended connect order: **DLT first** (longest lead time) → Supabase → MSG91 → Meta →
WhatsApp → LinkedIn. `[source: CONNECT_READY_PLAN.md]`

## 10. Mistakes we actively avoid (from audit + mistake register)

From `MISTAKES.md` (written before build) and the 2026-12-06 full audit
(`audit-2026-12-06/MASTER_AUDIT_REPORT.md`: 9 CRITICAL / 23 HIGH / 29 MED / 20 LOW /
28 future-risks — fix round closed 7 CRITICAL-scope + 20 HIGH + 25 MED + 18 LOW;
`audit-2026-12-06/FIX_REPORT.md`):

1. Secret leak via old website data.json (sessionSecret/accounts/otps) — extractor copies
   only services/offers/faqs/public settings; grep = 0 hits before any push.
2. Publishing the support WhatsApp number without founder decision — never hardcoded.
3. Inventing the FLAT 50% cap — cap stays `null` in code until founder decides.
4. Fake services/prices (per-kg, Wash & Fold, Express, wallet, ₹29 in Wash & Iron) —
   seed-only data + triple count check (155 = 155 = README).
5. Fake-live claims (payment/backend/reviews looking live) — honest "not connected" copy.
6. Catalogue drift between app and website — automated count checks.
7. Pricing boundary bugs (₹498/₹499, ₹197/₹198) — boundary unit tests.
8. Reusing the old developer's package name — new placeholder + founder flag.
9. Fabricated service artwork — none invented; icon-only UI.
10. Absence framing ("no shop/outlet") — positive coverage framing only.
11. Pushing binary/secret files to GitHub — explicit manifest + read-back grep.
12. OTP test code leaking into production (audit C-01) — fail-closed triple gate.
13. Forged admin session (audit C-04) — server-session verification, app_metadata roles.
14. Display total ≠ saved total (audit H-01) — single-source `estimateForOrder`.
15. Client-side price tampering (audit C-03) — keys+qty only, server recompute.
16. Unapproved legal promises (audit C-07) — neutralised wording everywhere (see §11).
17. Basket key collisions across item groups (Guardian HIGH-1, first build) — group in key.
18. Giant-zero dashboard / confusing wording — founder-flagged, fixed in Admin v2 (stage chips).
19. Trusting a builder's "all pass" — every build round gets an independent Guardian
    re-check that re-runs tests itself before anything is called done.

## 11. Terms & legal status

- In-app legal pages exist (Terms / Privacy / Refund) with **neutral wording only**.
  Earlier unapproved promises (free re-clean, damage compensation, response-time
  guarantees, two conflicting damage wordings — audit C-07) were **removed**; one neutral
  wording is used everywhere. The only service promise kept is "back in 24–48 hours"
  (locked service truth). `[source: FIX_REPORT.md, Guardian re-check]`
- Store legal drafts (DPDP/grievance) are in `store/LEGAL_DRAFTS.md` — **DRAFT, founder
  approval pending**; grievance officer name/address not yet provided (founder skipped
  2026-11-29). No legal promise is live until the founder approves final wording.
- Play Data Safety + Apple privacy labels are prepared in `store/` but nothing submitted.

## 12. Teams, members and skills used

Work is done by coordinated AI agent teams under the founder/owner, with a
strict builder ≠ checker rule. Roles used across rounds: **Coordinator** (single
deployer, merges work), **Builder lanes** (customer app / admin / backend-schema / store
pack), **Guardian Angel** (independent verifier with veto — re-runs tests, own-eyes
screenshots), **Devil's Advocate** (attacks the build: edge cases, post-launch failures),
**Phone Visual Auditor** (measured checks at 360/393/430 + Safari fold), **User-Test
personas** (customer, price-sensitive customer, admin/owner, partner, developer, UI/UX).
`[source: BUILD_REPORT.md, QA_DA_REPORT.md, audit reports]`

Skills (playbooks in `~/workspace/custom-skills/`, one line each):

- `frontend_craft` — disciplined responsive frontend building (semantic structure, honest budgets).
- `ui_ux_pro_max` — design-system choices from a verified database, not guesswork.
- `design_taste_frontend` — prevents the generic "AI-generated" look while building.
- `website_design_craft` — pages that don't look AI-made; build + audit craft.
- `design_motion_spec` — animation timeline written first (element, ms, easing), then built.
- `design_handoff_spec` — per-component spec sheets (size, colour tokens, states, phone behaviour).
- `design_critique_structured` — structured design critique before delivery.
- `animation_craft` — frame-based animation with consistency checks.
- `web_quality_audit` — measured quality (evidence, not scores).
- `website_quality_gate_all_departments` — department-wise quality gates + user-test rules.
- BugHunter security skills (`bughunter-hunt-xss/idor/auth-bypass/jwt-crypto/sqli` etc.) —
  defensive security audit techniques, used only on our own product.

## 13. Founder decisions still pending (nothing decided silently)

1. FLAT 50% cap value (code: `null` = no cap).
2. ₹29 ban scope — the 5 entries with XtraSaver ₹29 (untouched).
3. Final legal wording approval + grievance officer name/address.
4. Serviceable PIN code list (configurable, currently open).
5. XtraSaver prices for 16 items that lack them.
6. Final app package name (placeholder `in.clothlab.app`).
7. Support WhatsApp number publish — yes/no.
8. Final-bill customer-approval rule (toggle default OFF).
9. Keystore backup into founder's password manager (keystore is local-only today).
10. DUNS/organization-account path for stores — **parked by founder 2026-12-06**
    ("pehle working banao"); Udyam card exists, GST does not.
    `[source: FIX_REPORT.md founder-decisions list; founder message 2026-12-06 21:47 IST]`

## 14. Build identity (what this pack describes)

- Code commit: `bb1a777` (local git HEAD, 2026-12-06) — includes Admin v2 (`2b37656`).
- Pilot APK v2: EAS build `1dd921e9-5532-40e2-b543-1489234bcd70`, finished 2026-12-06
  22:18 IST, `builds/ClothLab-pilot-v2.apk` (91 MB, integrity OK — not in this pack).
- Checks at this commit: 373 PASS / 0 FAIL, tsc PASS, lint clean (Guardian re-ran).
- GitHub: the owner's private repo `clothlab-app`; remote snapshot head
  `5c5fa824` (Admin v2 + eas.json pilot profile push still pending — local is ahead).

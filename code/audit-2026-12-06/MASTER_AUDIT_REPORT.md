# ClothLab New App — Full Independent Audit Report

**Date:** 2026-12-06 (founder-ordered, 17:16 IST)
**Auditor:** Independent audit coordinator + 6 department lanes (none of whom built the app)
**Scope:** Read-only. No code changed, nothing deployed, nothing pushed.
**App:** `~/workspace/clothlab-app/` — Expo SDK 58 + TypeScript + Expo Router; preview APK built 2026-12-06; the owner's private GitHub repo `clothlab-app` (remote head `21e397c`).

---

## 1. Coverage Map

| # | Department / section | Lane | Status |
|---|---|---|---|
| 1 | Customer logic: OTP, catalogue, basket, pricing math, slots, orders, cancel/repeat, idempotency, edge cases | L1 | ✅ Audited |
| 2 | Admin ops: auth gates, final bill, promos, toggles, CSV, audit log | L2 | ✅ Audited |
| 3 | Partner ops: pickups/deliveries, count entry, PII exposure | L2 | ✅ Audited |
| 4 | Backend/schema/security: RLS line-by-line, leak test, secrets scan (tree + git history + APK bundle), BugHunter skills | L3 | ✅ Audited |
| 5 | Phone visual/UX: 25 fresh screenshots at 360/393/430 + Safari-fold, own-eyes | L4 | ✅ Audited (logged-in states code-only — see §9) |
| 6 | Store/launch/legal: listing, Data Safety, reviewer plan, DPDP, legal promises | L5 | ✅ Audited |
| 7 | Future/traffic/operations failure modes: pre-mortem at 100/1k/10k orders/day | L6 | ✅ Audited |
| 8 | Coordinator baseline: check suite, tsc, lint, catalogue recount, secrets scan | Coordinator | ✅ Re-run independently |

**NOT COVERED (with reason):** live Supabase behaviour (not connected — nothing to test); real SMS delivery (no provider); native-device rendering (no Android device/emulator available to auditors — founder real-phone check pending); EAS dashboard env vars (no CLI session at audit time); clothlab.in live status (not fetched); production AAB merged manifest (no production build exists).

## 2. Coordinator-Verified Baseline (re-run, not copied)

- `npm run check` — **92 PASS / 0 FAIL, exit 0** (but see H-05: scripts test copies of the logic, not the app modules).
- `npx tsc --noEmit` — **PASS**. `npm run lint` — **0 errors / 0 warnings**.
- Catalogue recount (independent Python over `src/data/catalogue.json`) — **6 services / 155 items exact**: Wash & Iron 10 (₹30), Steam Iron 15 (₹15), Dry Cleaning 107 (₹35), Shoe Cleaning 3 (₹300/pair), Bed & Bath 9 (₹85), Household 11 (₹50).
- Basket keys — **238 priced entries, 238/238 unique** (`slug|group|item|variant`).
- Pricing triple-match (words+digits+math, independently recomputed) — ₹498/₹499 XtraSaver boundary ✓, ₹197/₹198 fee boundary ✓, FLAT50 examples ✓, no stacking ✓, **no invented FLAT 50% cap anywhere**.
- Secrets scan — **CLEAN**: WhatsApp number 0 hits (only the banned-list guard string in `scripts/check-counts.mjs:26`); ₹29 string guard/docs only; per-kg 0; Wash & Fold 0; Firebase config 0 (comment "NOT used" only); no tokens/keys/passwords in tree, git history, or APK bundle.
- `credentials.json` + `credentials/clothlab.keystore` — exist, permissions `600`, gitignored, never tracked. Contents not read.
- RLS design — 14/14 tables ENABLE + FORCE RLS; no cross-customer read hole found in policies as written (the hole is own-order tampering — C-03).

## 3. Verdict by Gate (honest)

| Gate | Verdict |
|---|---|
| Founder-only device test (preview APK) | ✅ **GO** — with the known test-OTP caveat; founder/trusted testers only |
| Sharing APK beyond founder/trusted testers | ❌ **NO** — test-OTP impersonation (C-01) + forgeable admin (C-04) |
| Play closed test (12 testers × 14 days) | ❌ **NO** — needs C-01, C-02, C-06, C-08 closed first |
| Public store launch | ❌ **NO** — 9 CRITICAL blockers open |
| Live customer orders | ❌ **NO** — no backend exists; orders never leave the customer's phone (C-02) |

**Severity counts (merged, deduped): CRITICAL 9 · HIGH 23 · MEDIUM 29 · LOW 20 · FUTURE-RISK 28.** No live secret leak was found (Andon Cord not triggered) — the CRITICALs are launch-blocking design/config defects, not an active breach, because no backend is connected yet.

---

## 4. CRITICAL Findings (launch-blockers)

**C-01 — OTP test mode fails open: a production build without one env var shows the login code on screen.**
`src/lib/config.ts:21` (`isProduction = EXPO_PUBLIC_ENV==='production'`), `src/lib/otp.ts:30-35` (non-production → test mode), `src/app/login.tsx:20` (testCode in router params), `src/app/otp.tsx:48` (code displayed). `eas.json` production profile sets **no env**. Anyone with such a build logs in as any phone number. UNVERIFIED whether EAS dashboard env sets it — verify with `eas env:list`. *Fix: gate test mode on `__DEV__` only; pin `EXPO_PUBLIC_ENV=production` in eas.json; remove testCode from route params.* (L1-C1, L2-F2, L3-F2, L6-F02)

**C-02 — No backend exists: orders never leave the customer's phone.**
`src/lib/supabase.ts:1-11` is a placeholder; all data is on-device AsyncStorage (`src/lib/store.ts:15-18`); admin reads the same device's storage. At 100 orders/day on 100 phones, the founder sees zero. Public launch as-is = customers "book" pickups nobody ever sees. *Fix: hard gate — Supabase connected + server order path + extended leak-test PASS before any public build.* (L5-C1, L6-F01, L3-F5)

**C-03 — At Supabase connect, customers can insert tampered orders (₹0 orders, self-delivered).**
`supabase/schema.sql:289-301` insert policies check ownership only; `applied_price`, totals, `status`, `final_total`, `promo_code` are client-supplied; no RPC/Edge Function recomputes from catalogue. Via raw PostgREST with the anon key, any customer can place ₹1 orders or mark their own order delivered. *Fix: remove client INSERT; single server RPC that resolves lines, recomputes, forces `status='new'`.* (L3-F1)

**C-04 — Admin/partner role is client-forged; no server auth.**
`src/context/AuthContext.tsx:34-38` mints tokens from `Math.random`; role is a plain string in AsyncStorage; screens trust `session.role` (`admin.tsx:55`, `partner.tsx:38`); deep link `clothlab://admin` reachable. Anyone with the APK can forge an admin session and reach all orders/phones/addresses/final bills/CSV. *Fix: server-issued admin/partner auth (Supabase Auth + 2FA), role from server claims, SecureStore.* (L2-F1, L3-F3)

**C-05 — "SMS mode" never sends an SMS; the locked OTP spec is not implemented.**
`src/lib/otp.ts:51-74` generates the code locally (`Math.random`), stores a djb2 non-crypto hash in an in-memory Map, returns ok with **no provider call anywhere in `src/`**. Comments claiming HMAC-SHA256 + per-IP/global caps describe a server that does not exist. With a provider URL set, login silently dead-ends. *Fix: server OTP endpoint (HMAC, CSPRNG, per-phone/IP/global caps) called from the app.* (L1-C2, L3-F2, L6-F05)

**C-06 — Privacy policy URL and public account-deletion URL do not exist.**
`store/LISTING_COPY.md:90`, `store/PLAY_DATA_SAFETY.md:23,28` — both gated on clothlab.in (not launched); in-app policy is a DRAFT banner (`src/app/legal.tsx:36`). Hard rejection on both stores. *Fix: publish final policy + deletion page on clothlab.in before submission.* (L5-C2)

**C-07 — Legal promises are live in FAQs as FINAL while founder approval is pending — and damage wording conflicts.**
FAQ7/FAQ11 (`src/data/catalogue.json:2115,2135`) promise free re-clean, "fair value", 48h ack/30-day resolve — shown via `src/app/support.tsx:42` with no DRAFT marking — while `src/app/legal.tsx:21` says "up to 10× cleaning charge" (DRAFT). Two different damage promises are simultaneously live. Founder skipped keep/remove on 2026-11-29. *Fix: founder decision, then one approved wording everywhere.* (L5-C3, L4-H3)

**C-08 — No developer accounts, no production builds.**
Play $25 / Apple $99/yr accounts not created (founder gates, `store/BUILD_AND_SIGNING.md:19-21`); `builds/` holds only the preview APK — no AAB, no IPA. Nothing submittable exists. *Fix: founder creates accounts in his name; EAS production AAB + IPA.* (L5-C4)

**C-09 — Reviewer demo login cannot be activated.**
`store/REVIEWER_DEMO_ACCOUNT.md:13-15` is plan-only, blocked on backend. Reviewers cannot pass real-SMS OTP = rejection. *Fix: server-side reviewer allowlist after C-02 closes.* (L5-C5)

## 5. HIGH Findings

**H-01 — Review screen shows a different total than the order saved.** Manual "first 3 orders" Switch (`src/app/basket.tsx:56-58`) drives displayed totals (`review.tsx:118-135`); booking recomputes from history (`review.tsx:80-84`). Customer sees FLAT 50%, is silently charged more. *Fix: display history-computed totals; remove toggle.* (L1-H1)

**H-02 — Any PIN accepted; Jaipur 20 km not enforced.** `src/lib/config.ts:15,42-44` empty PIN list returns true for every PIN incl. `''`, `123`; no 6-digit format check. Orders from anywhere in India accepted. *Fix: `/^\d{6}$/` + founder PIN list; block booking while list empty.* (L1-H2, L5-H6)

**H-03 — Admin toggles are dead switches.** Offer toggle and final-bill-approval toggle write settings nothing reads (`admin.tsx:133-138` vs static `config.ts:13,7`); calculator/stain-guide routes have no settings check (deep-link bypass); all toggles are per-device. Admin turning FLAT 50% off changes nothing. *Fix: read stored settings at booking/route level; move settings server-side.* (L1-H3, L2-F9, L3-F13)

**H-04 — Carpet billed "per piece"; locked truth is per sq ft.** Catalogue Household `unit:"per piece"`, Carpet ₹55 with no per-item unit override (`types.ts:3-6`). *Fix: per-item unit; Carpet = per sq ft with area qty.* (L1-H4, L5-M6)

**H-05 — Check suite tests copies of the logic, not the app.** `scripts/check-*.mjs` reimplement pricing/OTP/orders inline; three hardcoded `check(..., true, …)` passes. 92 PASS does not prove `src/lib/*` correct — drift is invisible. *Fix: import real TS modules in checks; delete tautologies.* (L1-H5, L3-F15)

**H-06 — Account deletion is incomplete and reversible by accident.** `store.ts:74-80` deletes profile/sessions only; orders keep phone/name/address and reappear on re-login (and still consume FLAT50 slots); delete is one tap with no confirmation (`account.tsx:69-73`); policy under-discloses retention (`legal.tsx:13`). *Fix: anonymise order PII on deletion; confirm dialog; disclose exact retention.* (L1-H6, L5-H1, L5-L1)

**H-07 — "Download my data" produces no file.** `account.tsx:65-68` shows a 1,500-char truncated Alert. DPDP export promise unfulfilled. *Fix: real JSON file + share sheet, or remove claim.* (L1-H7, L5-H2)

**H-08 — Final bill editable at any status, unbounded.** `admin.tsx:119` always rendered; only check is integer ≥0 (`parseInt` accepts `12abc`→12); ₹0 or ₹10,00,000 accepted; editable after delivery/cancellation; no comparison to lines. *Fix: write only in confirmed→picked-up, cap vs recomputed lines, lock after delivered, require reason.* (L2-F4)

**H-09 — Promo duplicates possible; no edit/delete/expiry.** `admin.tsx:130` appends without duplicate check; basket `find()` silently uses first. (Earlier M4 confirmed.) *Fix: unique-code constraint + edit/deactivate + validity window.* (L2-F6)

**H-10 — Promo honoured at booking without re-validation.** `review.tsx:83` trusts basket state; `validPromo` checks only 1–90 range. Deactivated promo still discounts; tampered `{pct:90}` state = 90% off. *Fix: re-resolve promo server-side at booking.* (L2-F7, L3-F10)

**H-11 — CSV export dumps all customer phones, unaudited, formula-injection unsafe.** `admin.tsx:84-92` renders phone+name on screen; name is customer-controlled and unsanitised (`= + - @` executes in Excel); no audit row. *Fix: mask, sanitise, audit every export, re-auth.* (L2-F10, L3-F19)

**H-12 — Audit log is forgeable and incomplete.** Plaintext `cl_audit` truncated at 500 rows (`store.ts:64-68`); promo add, CSV export, customer approval not logged; schema `audit_log` has no append-only enforcement. *Fix: server append-only log with hash chain; log money/PII actions with before→after.* (L2-F11, L3-F6)

**H-13 — Partner identity is one hardcoded `partner-1`.** `partner.tsx:20,33` ignores session phone; full name+phone+address shown for all assigned orders incl. delivered, no expiry. No per-partner separation can exist. *Fix: per-partner server accounts; PII only while job active.* (L2-F12, L3-F14, L6-F11)

**H-14 — No status-flow or final-bill guards (app or schema).** Schema triggers are only `set_updated_at` + past-pickup-on-insert; app `update()` accepts any patch; partner can mark delivered from `ready` (skips out-for-delivery) and `paymentMethod` is never recorded. (Earlier M8 confirmed, pervasive.) *Fix: single transition function with allowed-from map + preconditions, enforced in store/server.* (L3-F4, L2-F14, L1-M9)

**H-15 — Schema↔app identity mismatch; partner role cannot be stored.** Schema assumes `auth.uid()`; app identity is phone-only local profiles; `sessions.role` allows only `customer|admin` (`schema.sql:151`); no partner policies; `orders.partner_id` has no FK. Connecting as-is breaks partner flow. *Fix: identity bridge + partners table + policies before connect.* (L3-F5)

**H-16 — APK manifest permissions exceed the declared set.** `store/PERMISSIONS.md` claims INTERNET only; preview APK declares `READ/WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`, `DUMP`, `VIBRATE`. *Fix: `blockedPermissions` in app.json; verify production AAB manifest.* (L3-F7, L5-H3)

**H-17 — Fake-live copy inside the app.** FAQ1 "get the app on Google Play" (not on Play), FAQ10 "Delete Account page on this website" (doesn't exist), FAQ9 "add a note while booking" (no note field), review screen "Pickup booked" with no pilot disclaimer. *Fix: app-context FAQs; pilot disclaimer until backend live.* (L5-H4, L4-M10)

**H-18 — FLAT 50% uncapped; terms/code mismatch.** Saving = `regularTotal/2` with no ceiling (`pricing.ts:51`); terms say "first 3 **completed** orders", code counts first 3 **non-cancelled** (`orders.ts:98-101`). Founder cap decision pending = unlimited 50% liability. *Fix: founder decides ₹ cap; align terms + code.* (L5-H5, L1-M3, L6-F07)

**H-19 — No store-final screenshots exist.** `store/assets/screenshots/` absent; existing shots are web-export 393px, labelled PROVISIONAL by the plan itself; no iOS sets. *Fix: capture from production build on real devices after design pick.* (L5-H7)

**H-20 — Grievance officer unnamed; DPDP notices thin.** `legal.tsx:15` "to be added on founder approval"; no consent/purpose/retention/breach wording. *Fix: founder names officer + address; final legal pass.* (L5-H8)

**H-21 — ₹29 visible on the price list (5 items).** `src/data/catalogue.json:110,263,943,2034,2075` — `xtraPrice: 29` (Dress, Sweater Half, Vest, Chair Cover, Table Mat), rendered "XtraSaver ₹29". Regular price ₹29 = 0; Wash & Iron starts ₹30 ✓. **Scope UNVERIFIED:** if the founder ban is absolute → violation; if Wash-&-Iron-start-only → pass. `check-counts.mjs` only greps the string `"₹29"`, missing numeric 29. *Fix: founder confirms scope (one line); make the check numeric.* (L4-H1, L1-M8, L3-F17)

**H-22 — Standalone Timeline shows a fake booked state.** `src/app/timeline.tsx:17` pre-filled step-1 dot with no order; Home "Track Your Order" leads here instead of real orders. *Fix: point Track to My Orders; remove or make real.* (L4-H2)

**H-23 — Internal/unfinished language on customer surface.** "Policies (Draft)" header, "marked DRAFT until final legal approval", OTP "Test mode (no SMS provider yet): your code is …". *Fix: legal decision; test banner `__DEV__`-only, never in URL.* (L4-H3)

---

## 6. MEDIUM Findings

- **M-01 Payment method hardcoded** — `review.tsx:108` always `'upi-on-delivery'`; no Cash/UPI selector. Cash customers misrecorded. (L1-M1)
- **M-02 Offer-flag bookkeeping broken** — `offerFirst3` set even when XtraSaver/promo won (`review.tsx:101`); `restampOfferFlags` dead code; cancelling order #1 after #4 placed leaves #4 at full price forever. (L1-M2)
- **M-03 Quantity unbounded in UI** — `BasketContext.tsx:30-38` no cap; negative qty → negative preview total; booking resolver caps 1–99 only at the end. (L1-M4)
- **M-04 Empty-basket checkout guarded only by a disabled button** — `book()` has no `lines.length` check. (L1-M5)
- **M-05 Slot window max-date not enforced at booking** — `isValidPickupSlot` (`slots.ts:50-56`) accepts any future date; IST midnight boundary itself verified correct. (L1-M6)
- **M-06 XtraSaver missing on 16 of 238 priced entries** — `xtraPrice: null` (Wallet, Helmet, Carpet, Socks…) vs "XtraSaver prices on every item" copy. (L1-M7)
- **M-07 Basket not persisted; promo survives checkout** — app kill loses basket/slot; `clear()` doesn't clear promo → silently applies to next basket. (L1-M10)
- **M-08 Repeat order uses stale snapshot prices** in preview (booking re-resolves correctly). (L1-M11)
- **M-09 Weak session/OTP hygiene** — `Math.random` tokens in plaintext AsyncStorage, expired sessions never purged, OTP resend resets attempt counter (25 guesses/hour/phone), no IP/global cap in code. Multi-session behaviour itself matches locked truth. (L1-M12, L3-F18)
- **M-10 Partner count entry validates rupees, not counts** — any integer ≥0 accepted; counts never captured, so mismatch is undetectable. (L2-F13)
- **M-11 Races: whole-object last-writer-wins** — no version check on updates; double-tap Accept duplicates history; partner save overwrites admin changes; offer eligibility non-atomic; idempotency key is per-mount `useRef` (remount = duplicate order). (L2-F15, L3-F9)
- **M-12 Role separation is UI filtering over one shared pool** — `getAllOrders()` callable from any screen; one missed filter = full leak. (L2-F16)
- **M-13 Leak-test harness too thin to be the launch gate** — honest (exit 2 unconfigured ✓) but has no INSERT-tamper tests (C-03 passes it), no DELETE/anon-insert/FORCE-RLS checks. Passing it ≠ safe. (L3-F8)
- **M-14 RLS/policy gaps** — profile phone mutable via FOR ALL policy; soft-deleted orders readable (no `deleted=false` in SELECT); no GRANT/REVOKE statements; trigger functions lack `SET search_path`; `otps.attempts` no ≤5 CHECK; no index on `otp_send_log.ip`. (L3-F11)
- **M-15 Deep-link surface** — unverified custom scheme `clothlab`, no App Links; OTP code travels in route params. (L3-F12)
- **M-16 Package name still placeholder** — `in.clothlab.app` (`app.json:10,18`); becomes permanent at first Play upload. (L5-M1)
- **M-17 Apple icon is a provisional 2× upscale** — native source only 512px. (L5-M2)
- **M-18 Age rating absent; 18+ term unenforced** — no age gate, no rating questionnaire answers. (L5-M3)
- **M-19 iPad support on with no iPad screenshot plan** — `supportsTablet: true`. (L5-M4)
- **M-20 Listing overstates XtraSaver** — "applied automatically on orders of ₹499 and above" vs best-saving-wins code. (L5-M5)
- **M-21 Data Safety gaps** — Play table omits session token, audit log, admin CSV export; email declared "collected" though never collected in-app. (L5-M7)
- **M-22 In-app privacy route claim wrong** — docs say Account → Legal; Account screen has no Legal link (it's under Support). (L5-M8)
- **M-23 Duplicated titles on nearly every screen** — header title + identical in-page title. (L4-M4)
- **M-24 Logged-out/empty states inconsistent** — Basket premium card vs bare text elsewhere; Admin/Partner restricted are dead-ends with no Back/Home. (L4-M5)
- **M-25 Slots CTA not sticky** — "Review Booking" below the fold at 360px after 4 days of chips. (L4-M6)
- **M-26 No safe-area inset on basket bar** — no overlap, but Safari/home-indicator clearance UNVERIFIED on device. (L4-M7)
- **M-27 Absence/negative framing** — "You are not logged in", "No orders yet", "No saving applied". (L4-M8)
- **M-28 Variant rows blend inside one card** — no divider between variant rows (Dry Cleaning). (L4-M9)
- **M-29 Money CHECK gaps in schema** — no `xtra_price <= price`, `saving_amount` can exceed total, no `sum(lines)=regular_total` reconciliation. (L3-F16)

## 7. LOW Findings

- **L-01** Delivery label always +48h, never shows 24h possibility (`slots.ts:72-77`). (L1-L1)
- **L-02** OTP valid at exact expiry instant (`now > expiresAt`). (L1-L2)
- **L-03** Duplicate booking attempts burn order sequence numbers → gaps in order codes. (L1-L3)
- **L-04** `resolveBasketLines` doesn't dedupe duplicate keys in raw input. (L1-L4)
- **L-05** Calculator qty unbounded; estimate ignores XtraSaver/offer/fee. (L1-L5)
- **L-06** Admin list shows all phones unmasked. (L2-F17)
- **L-07** Misc validation: promo code no charset/length limit; `store.write` swallows errors (silent save loss). (L2-F18)
- **L-08** Listing spec sources are third-party blogs, not official Play/Apple docs. (L5-L2)
- **L-09** No `versionCode`/`buildNumber` in app.json; no `autoIncrement` in eas.json. (L5-L3)
- **L-10** "Platform fee FREE" in-app (`review.tsx:134`) not in locked truth or listing — founder confirm or remove. (L5-L4)
- **L-11** Adaptive-icon foreground is the full-bleed 512 tile — may crop oddly under masks. (L5-L5)
- **L-12** OTP Resend tap target ~34px (below 44px). (L4-L11)
- **L-13** Small text: "from/per piece" 11px, slot chips 12px. (L4-L12)
- **L-14** Home feels generic: hero has no CTA; cards text-only, no icons/imagery. (L4-L13)
- **L-15** Account shows raw role word "· customer"; nav cards oversized empty boxes. (L4-L14)
- **L-16** EmptyState "ClothLab" badge pill — brand already in header (element-necessity). (L4-L15)
- **L-17** Basket Switch renders as floating white circle in web export — native UNVERIFIED. (L4-L16)
- **L-18** Slots have no Today/Tomorrow labels; exhausted today silently starts tomorrow. (L4-L17)
- **L-19** Admin logged-in: one long scroll, raw ISO timestamps, CSV as raw text — functional, not ops-premium. (L4-L18)
- **L-20** Predictable order ids/codes (`ord_<ts>_<seq>`, `CL000001`) — enumeration surface if a code-lookup endpoint is ever added. (L3-F20)

## 8. FUTURE-RISK Register (pre-mortem, Lane L6 — 28 risks)

Full table with likelihood/impact/mitigation/owner was produced by Lane L6 and is summarised here by theme. Top 5 kill-risks:

1. **Launching on the local-only architecture (F-01)** — fails at order #2 from a second phone, not at scale. *Mitigation: hard launch gate (C-02).*
2. **Test-OTP impersonation if the APK leaks (F-02)** — WhatsApp-forwarded preview APK = login as anyone. *Mitigation: build-time kill-switch (C-01).*
3. **Keystore loss (F-03)** — single local file; workspace loss before Play App Signing = listing can never update. *Mitigation: Play App Signing + off-device backup in founder password manager, verified by test build.*
4. **Uncapped FLAT 50% + COD economics (F-07+F-08)** — per-SIM eligibility, free-text addresses, no PIN enforcement → farming + refusal losses. *Mitigation: founder ₹ cap + velocity checks + first-order advance.*
5. **DLT/SMS lockout or OTP cost bomb (F-04+F-05)** — OTP-only login, DLT not done, client-only rate limits. *Mitigation: DLT go-live tested on real SIMs + server-side caps + spend alerts.*

Remaining risks (ID: scenario — owner): F-06 slot overload/no capacity cap (Muse) · F-09 final-bill disputes, no evidence trail (Muse/Founder) · F-10 damage claims without pickup photos (Muse/Legal) · F-11 partner single-point failure (Founder/Muse) · F-12 cash reconciliation/theft (Muse) · F-13 scale wall: no pagination, free-tier limits, unbounded log tables (Muse/Founder) · F-14 price-change chaos: bundled catalogue needs store build per edit (Muse) · F-15 no force-update/OTA — buggy v1 lives forever (Muse) · F-16 no crash reporting/analytics (Muse) · F-17 no push notifications (Muse) · F-18 silent offline data loss (Muse) · F-19 data-breach blast radius + DPDP notification (Muse/Founder) · F-20 DPDP/grievance load on one person (Founder/Legal) · F-21 support black hole — WhatsApp unpublished (Founder) · F-22 store rejection/removal loops (Muse/Founder) · F-23 iOS absence — founder himself on iPhone 15 (Founder) · F-24 backup/restore unproven (Muse/Founder) · F-25 seasonal spike (Diwali/weddings) (Founder/Muse) · F-26 single-person bus factor (Founder) · F-27 competitor response to transparent pricing (Founder) · F-28 Jaipur-only ceiling baked in (Muse).

## 9. UNVERIFIED Items (exact verify step for each)

1. **EAS dashboard env vars** (`EXPO_PUBLIC_ENV`, `EXPO_PUBLIC_PILOT_ADMIN`) — run `eas env:list` / read production build log. Determines C-01/C-04 severity in shipped builds.
2. **Live RLS behaviour** — connect founder Supabase, run schema, run extended leak-test with 2 test users + INSERT-tamper cases.
3. **Production AAB merged manifest** permissions/targetSdk — `aapt2 dump badging` on the production AAB (H-16).
4. **Founder intent on ₹29 scope** — one-line founder confirm: absolute ban vs Wash-&-Iron-start-only (H-21).
5. **Keystore backup** — founder confirms password-manager entry exists (values never in repo/chat).
6. **Native-device rendering** — founder Android real-phone pass: logged-in account/admin/partner, real order timeline, basket-with-items, Safari clearance, Switch rendering, keyboards.
7. **clothlab.in live status** — fetch privacy + deletion pages at submission time.
8. **Developer accounts truly absent** — founder confirms Play/Apple account status.
9. **Support email / Instagram ownership** — founder confirms control before public listing.
10. **Supabase default GRANTs** on a fresh project — verify at connect time (M-14).
11. **Real SMS/OTP delivery** — only after server endpoint exists + real SMS on physical phone.

## 10. Recommended Fix Order (for founder approval — nothing fixed in this audit)

1. **Before any APK leaves founder's hands:** C-01 (fail-closed OTP + prod env), C-04 (server auth design), H-21 (₹29 scope decision).
2. **Backend connect sprint:** C-02, C-03 (server order RPC), C-05 (server OTP), H-14/H-15 (transition guards + partner model), M-13/M-14 (extended leak-test + policy fixes), H-03/H-09/H-10/H-11/H-12 (toggles, promos, CSV, audit).
3. **Money-trust fixes:** H-01 (review total), H-08 (final bill bounds), H-18 (FLAT50 cap — founder decision), H-02 (PIN list — founder), H-04 (carpet unit).
4. **Store sprint:** C-06 (privacy URLs), C-07 (legal decisions — founder), C-08 (accounts — founder), C-09 (reviewer login), H-16/H-17/H-19/H-20, M-16 (package name — founder), M-17 (icon source — founder).
5. **Polish:** remaining MEDIUM/LOW, force-update + crash reporting (F-15/F-16) before public launch.

*Audit method note: 6 lanes ran in parallel, read-only, each with file:line evidence. Coordinator re-ran the check suite, tsc, lint, catalogue recount, and secrets scan independently. Screenshots: `audit-2026-12-06/screenshots/` (25 PNGs, fresh web export, 360/393/430 + Safari-fold).*

# ClothLab Fix Round — Report

**Date:** 2026-12-06 (founder-ordered fix round, 19:29 IST)
**Coordinator + 5 expert lanes** (L1 security/auth, L2 money/logic, L3 backend/schema, L4 frontend/UX, L5 store pack). Coordinator = single deployer.
**Source list:** `MASTER_AUDIT_REPORT.md` (same folder) — 9 CRITICAL · 23 HIGH · 29 MEDIUM · 20 LOW · 28 FUTURE-RISK · 11 UNVERIFIED.
**Commits:** local `1e50f1b` → GitHub `9cbbfc82dd52f619900ab1539b2a2a7cb65f73eb` (private repo, read-back verified). One calculator line (L-05 qty cap) committed after — see git log.

## Founder decisions still owed (nothing below was decided for you)

1. **FLAT 50% cap** — ₹ ceiling per order, or no cap? (Config ready: `pricingConfig.flat50CapRupees`, default no-cap.)
2. **₹29 ban scope** — absolute ban, or Wash-&-Iron-start-only? (5 items show XtraSaver ₹29; prices untouched.)
3. **Legal promises** — approve final wording (re-clean / damage / timelines). Customer copy is neutral until you approve.
4. **Grievance officer** — name + postal address (DPDP/store requirement).
5. **Serviceable PIN list** — exact Jaipur PINs (format check live; membership enforced once list given).
6. **XtraSaver prices for 16 items** with none today (Wallet, Helmet, Carpet, Socks, …) — values or leave?
7. **Final package name** — confirm `in.clothlab.app` before first store upload (permanent after).
8. **Native ≥1024px icon master** + adaptive-icon safe-zone export (brand art not redrawn).
9. **Accounts (your taps):** Supabase project, MSG91 + DLT, Play Console ($25), Apple Developer ($99/yr), clothlab.in pages.
10. **Keystore backup** — save keystore + passwords in your password manager (values never in repo/chat).

## Connect table (connect-ready integrations)

| Kya connect karna hai | Connect ke baad kya automatic hoga |
|---|---|
| Supabase project (founder account) → run `schema.sql` + `order_rpc.sql` + catalogue seed → run leak-test | Orders server par jayenge, founder ko dikhenge; server price recompute (₹0-order impossible); RLS leak-test gate |
| Supabase Auth (admin/partner users with role claims) | Server-issued admin/partner login; forged local admin impossible; 2FA option |
| MSG91 account + DLT registration + server OTP endpoint → set `EXPO_PUBLIC_SMS_PROVIDER_URL` | Real SMS OTP; production login unblocks (until then production login refuses — by design) |
| Play Console + Apple Developer accounts | Production AAB/IPA builds, closed test (12 testers × 14 days), store submission |
| clothlab.in privacy + account-deletion pages | Store privacy gate opens (URLs already config-driven in app.json) |

## Verification (coordinator re-run, after all lanes + coordinator patches)

- `npm run check` — **313 PASS lines, exit 0** (was 92). Per file: counts 16 · pricing 11 · orders 22 · basket-keys 14 · premium 9 · fix-l1 56 · fix-l2 48 · fix-l3 86 · fix-l4 grep-gate ALL PASS · fix-l5 52.
- `npx tsc --noEmit` — **PASS**. `npm run lint` — **0/0**.
- Catalogue recount (coordinator, independent) — **6 services / 155 items exact**. Catalogue diff = Carpet unit + FAQ text only; zero price changes.
- Secrets scan — **CLEAN**: WhatsApp number 0 hits, per-kg only as FAQ question (answer: per piece), ₹29 string 0 in UI code, no tokens/passwords. `credentials.json` + keystore gitignored, untracked, never read.
- Internal-notes grep-gate — customer surface clean (no DRAFT/TODO outside comments).
- Old copied-logic checks (`check-otp.mjs`, `check-otp-adapter.mjs`) retired from `npm run check` (files remain in scripts/, unused).

## CRITICAL (9)

| ID | Status | Evidence / step |
|---|---|---|
| C-01 OTP fails open | **FIXED** | Test mode only `__DEV__`+pilot flag; production without SMS refuses login; eas.json pins production env. `config.ts:43`, check-fix-l1 PASS |
| C-02 No backend | **NOT-FIXABLE-NOW** | Founder step: create Supabase project → run schema+RPC+seed → leak-test PASS. Code is connect-ready; orders stay on-device until then (honest, no fake-live) |
| C-03 Tampered orders at connect | **FIXED (connect-ready)** | Client sends IDs+qty only (`orderContract.ts`); server RPC `create_order` recomputes, forces status new; client INSERT revoked. Live-verify at connect via extended leak-test |
| C-04 Forgeable admin | **FIXED (client, connect-ready)** | CSPRNG tokens, pilot tokens prefixed, restore requires server verify (fails closed), SecureStore. Server auth = founder Supabase step |
| C-05 SMS never sends | **FIXED (connect-ready)** | `smsProvider.ts` adapter, fail-closed unconfigured, CSPRNG+SHA-256 OTP, false claims removed. Real SMS = founder MSG91+DLT+endpoint step |
| C-06 Privacy/deletion URLs | **NOT-FIXABLE-NOW** | Founder step: publish clothlab.in pages. Config single-source in app.json, marked NOT LIVE everywhere |
| C-07 Legal promises live/conflicting | **FIXED + FOUNDER-DECISION** | One neutral wording everywhere; specifics removed. Founder approves final legal text |
| C-08 No dev accounts/builds | **NOT-FIXABLE-NOW** | Founder creates Play/Apple accounts (checklist in store/BUILD_AND_SIGNING.md) |
| C-09 Reviewer login | **FIXED (design) + NOT-FIXABLE-NOW** | Server allowlist design + 6 connect steps in store/REVIEWER_DEMO_ACCOUNT.md; activates after backend+SMS |

## HIGH (23)

| ID | Status | Evidence |
|---|---|---|
| H-01 Review total ≠ saved total | **FIXED** | Single source (history-computed) display=booking; regression test 500==500 / 900==900 (check-fix-l2) |
| H-02 Any PIN accepted | **FIXED + FOUNDER-DECISION** | `/^\d{6}$/` at booking; membership when list given. Founder: PIN list |
| H-03 Dead toggles | **FIXED** | settings.ts safe-default; Home/routes gate; basket+review+booking honour offer toggle (coordinator wiring) |
| H-04 Carpet per-piece | **FIXED** | Per-item unit; Carpet = per sq ft @ ₹55 (price unchanged) |
| H-05 Checks test copies | **FIXED** | pricing/orders/otp checks import real modules; tautologies deleted; old otp checks retired from suite |
| H-06 Deletion incomplete | **FIXED** | Order PII anonymised, confirm dialog, retention documented |
| H-07 Export no file | **FIXED** | Real JSON file via expo-file-system + share (native rebuild needed for device file; web fallback honest) |
| H-08 Final bill unbounded | **FIXED** | Status-window only, strict parse, >0 and ≤3× lines, reason required, locked after delivered |
| H-09 Promo duplicates | **FIXED** | Duplicate rejected, deactivate + validity dates; resolver rejects duplicate actives |
| H-10 Promo not re-validated | **FIXED** | Re-resolved at booking from stored list; tampered pct ignored |
| H-11 CSV PII/formula | **FIXED** | Masked list, formula-sanitised, audit-logged export via share |
| H-12 Audit forgeable | **FIXED** | Hash-chain (DB + local), append-only revokes, money/PII actions logged |
| H-13 Hardcoded partner-1 | **FIXED** | Session identity, PII only on active jobs, per-partner model in schema |
| H-14 No transition guards | **FIXED** | DB trigger + RPC + app transition function; order screen errors surfaced (coordinator try/catch) |
| H-15 Identity mismatch | **FIXED** | partners table, role 'partner', FK, bridge steps documented |
| H-16 Permissions exceed | **FIXED (config) + NOT-FIXABLE-NOW** | blockedPermissions in app.json; AAB manifest verify at first production build |
| H-17 Fake-live copy | **FIXED** | Play/note/website claims removed from FAQs |
| H-18 FLAT50 uncapped | **FIXED + FOUNDER-DECISION** | Cap config (default none); terms/code aligned to non-cancelled. Founder: cap value |
| H-19 No store screenshots | **FIXED (plan) + NOT-FIXABLE-NOW** | Production-build capture plan; capture after build + design pick |
| H-20 Grievance unnamed | **FOUNDER-DECISION** | Template ready (internal); founder names officer + address |
| H-21 ₹29 visible (5 items) | **FOUNDER-DECISION** | Prices untouched per locked truth. Founder: ban scope one-line. Follow-up: make check-counts numeric |
| H-22 Fake timeline | **FIXED** | Real latest-order timeline; Track → My Orders |
| H-23 Internal language on surface | **FIXED** | DRAFT markers gone (comments only); OTP banner dev-pilot only |

## MEDIUM (29)

M-01 payment selector **FIXED** · M-02 offer flag **FIXED** · M-03 qty clamp **FIXED** · M-04 empty-basket guard **FIXED** · M-05 slot max-date **FIXED** · M-06 XtraSaver 16 missing **COPY FIXED + FOUNDER-DECISION** (values) · M-07 basket persist + promo clear **FIXED** · M-08 repeat stale prices **FIXED** · M-09 session/OTP hygiene **FIXED** · M-10 partner counts **FIXED** · M-11 races/version **FIXED** · M-12 role separation **FIXED** (server RLS at connect) · M-13 leak-test depth **FIXED** · M-14 RLS gaps **FIXED** · M-15 deep-link/testCode **FIXED** · M-16 package name **FOUNDER-DECISION** · M-17 icon source **FIXED (documented) + founder asset step** · M-18 age rating **FIXED** · M-19 iPad **FIXED** (supportsTablet false) · M-20 listing XtraSaver **FIXED** · M-21 Data Safety **FIXED** · M-22 privacy route docs **FIXED** · M-23 duplicate titles **FIXED** (my-orders.tsx residual — minor, noted) · M-24 empty states **FIXED** · M-25 sticky CTA **FIXED** · M-26 safe-area **FIXED** (device verify owed) · M-27 absence framing **FIXED** · M-28 variant dividers **FIXED** · M-29 money CHECKs **FIXED**.

## LOW (20)

L-01 **FIXED** · L-02 **FIXED** · L-03 **FIXED** · L-04 **FIXED** · L-05 **FIXED** (qty cap 99 by coordinator; estimate honestly labelled quick-estimate) · L-06 **FIXED** · L-07 **FIXED** · L-08 **FIXED** (official doc URLs) · L-09 **FIXED** · L-10 **FIXED** (Platform fee FREE removed) · L-11 **FIXED (documented) + founder asset step** · L-12 **FIXED** (coordinator: 44px Resend target) · L-13 **FIXED** (order/[id] chip residual — minor, noted) · L-14 **FIXED** · L-15 **FIXED** · L-16 **FIXED** · L-17 **UNVERIFIED** (native Switch rendering — founder device test) · L-18 **FIXED** · L-19 **FIXED** · L-20 **FIXED** (random order codes).

## FUTURE-RISK (28) — disposition

Mitigated by this round: F-01 launch gate (C-02 honest NO), F-02 test-OTP kill-switch (C-01), F-04/F-05 OTP caps in code (server caps at connect), F-09 final-bill bounds+audit, F-12 cash method recorded + audit, F-18 write errors surfaced, F-22 store pack accuracy.
Founder steps: F-03 keystore backup + Play App Signing, F-07 cap decision, F-08 COD policy, F-11 partner hiring, F-20 grievance/legal, F-21 WhatsApp publish decision, F-23 iOS build after Apple account, F-24 backup test at connect, F-25 seasonal ops, F-26 bus factor, F-27 competitor watch.
Post-launch backlog (not now): F-06 slot capacity caps, F-10 pickup photos, F-13 pagination/scale, F-14 server catalogue, F-15 force-update/OTA, F-16 crash reporting, F-17 push notifications, F-19 breach runbook, F-28 multi-city.

## UNVERIFIED (11) — status

1. EAS dashboard env — moot for production (eas.json pin); `eas env:list` still a main-agent check at build time.
2. Live RLS — at Supabase connect (extended leak-test ready).
3. AAB manifest — at first production build.
4. ₹29 scope — founder one-line.
5. Keystore backup — founder confirms.
6. Native rendering — founder Android device pass (logged-in states, Switch, safe-area).
7. clothlab.in — founder publish + fetch verify.
8. Dev accounts — founder.
9. Support email/Instagram ownership — founder confirms.
10. Supabase GRANTs — explicit GRANT/REVOKE now in schema; verify at connect.
11. Real SMS — after server endpoint + real SIM test.

## Counts

- **FIXED (incl. connect-ready):** 7 CRITICAL-scope (C-01, C-03, C-04, C-05, C-07, C-09 + C-02 code-ready) · 20 HIGH · 25 MEDIUM · 18 LOW
- **NOT-FIXABLE-NOW (founder/external step named):** C-02 live, C-06, C-08, C-09 activation, H-16 manifest, H-19 capture, M-17 asset, L-11 asset
- **FOUNDER-DECISION:** FLAT50 cap, ₹29 scope, legal wording, grievance officer, PIN list, 16 XtraSaver values, package name
- **Tests:** 92 → **313 PASS**, tsc PASS, lint 0/0, catalogue 155 exact, secrets clean
- **GitHub:** local `1e50f1b` → remote `9cbbfc82` (60 text files, read-back verified; credentials/keystore/APK never pushed)

*Not self-certified: independent Guardian re-check is the main agent's next step. No EAS build was run in this round (main agent builds after Guardian pass). Preview APK on founder's phone predates these fixes — new build needed for device re-test. Note: non-dev preview builds now refuse login unless SMS is configured (fail-closed by design) — founder device test needs a dev+pilot build (`EXPO_PUBLIC_PILOT_OTP=1`).*

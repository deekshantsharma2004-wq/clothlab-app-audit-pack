# Google Play — Data Safety (DRAFT answers, nothing submitted)

App: ClothLab (package `in.clothlab.app` — see package-name warning in `BUILD_AND_SIGNING.md`; founder confirms before first upload).

Declare ONLY what the app actually collects. Every row below was cross-checked against `src/` on 2026-12-06 (L5 fix round). No card data is ever collected (Cash/UPI on delivery only). No email address is collected in-app — there is no email input field anywhere in `src/app/`; support email is a `mailto:` link in `src/app/support.tsx`, which opens the user's own mail app outside ClothLab.

**Does the app collect or share user data?** Yes — collects; shares only as listed below.

**Single source for public URLs (C-06):** `app.json` → `expo.extra.privacyPolicyUrl` = `https://clothlab.in/privacy-policy` and `expo.extra.accountDeletionUrl` = `https://clothlab.in/account-deletion`. **Both are NOT LIVE — BLOCKED until clothlab.in live (founder step).** No document in this pack claims either URL works today. Do not submit until both pages are live and verified by fetching them.

| Data type (Play category) | Collected | Shared | Purpose | Optional? | Code evidence |
|---|---|---|---|---|---|
| Phone number (Personal info) | Yes | With SMS provider — OTP delivery only (once backend is connected; BACKEND-PENDING) | Account login (OTP), order contact | Required for ordering | `src/lib/store.ts` Profile/Session/Order `customerPhone`; `src/lib/otp.ts` |
| Name (Personal info) | Yes | With delivery partner — that order only | Order fulfilment | Required for ordering | `src/lib/store.ts` Profile `name`; Order `customerName` |
| Address + PIN (Personal info) | Yes | With delivery partner — that order only | Pickup & delivery | Required for ordering | `src/lib/store.ts` Address `address`/`pin`; Order `address`/`pin` |
| Order history: items, amounts, slots, status (App activity / Purchases) | Yes | No | Order fulfilment, account history | Required | `src/lib/orders.ts` Order `lines`, totals, `pickupDate`/`pickupSlot`, `history` |
| Session token (Device or other IDs) | Yes | No | App functionality — keeps the user signed in (multi-session, 90 days) | Required for signed-in use | `src/lib/store.ts` Session `token`/`expiresAt` (`cl_sessions`); `src/context/AuthContext.tsx` |
| Admin audit log: actor, action, detail, timestamp (App activity) | Yes | No | App functionality — admin operations record | Admin-only; not customer-visible | `src/lib/store.ts` AuditEntry (`cl_audit`, max 500 rows); `src/app/admin.tsx` |
| Admin CSV export of customer list: phone, name, order count (Personal info, derived) | Yes (export feature over data already declared above) | No — admin internal use only; not shared with any third party | App functionality — operations export | Admin-only feature | `src/app/admin.tsx` `exportCsv` (`phone,name,orders`) |

**Not collected:** email address (never collected in-app; no email field in `src/` — if a user emails support from their own mail app, that happens outside the app and is not declared as in-app collection), payment card details (cash/UPI on delivery only), precise or approximate location (manual address entry; no location permission requested), contacts, photos, videos, audio, advertising ID, health data, financial data, web browsing history, search history. No analytics SDK in this build — if one is added later, this section must be updated before that build ships.

## Security practices (draft answers — verify against live backend before submitting)

- **Encrypted in transit:** Yes, when the backend is connected — all app↔backend traffic over HTTPS (Supabase). **BACKEND-PENDING:** until Supabase is connected and the leak test passes, this is a design statement, not a live fact. Do not submit until verified live.
- **OTP handling:** OTP codes hashed, never stored in plain text; rate-limited. **BACKEND-PENDING** (server-side enforcement goes live with the SMS provider + DLT setup).
- **Data deletion:** users can request deletion in-app (Account → Delete my account) and by email (clothlabdotin@gmail.com). Play also requires a public web deletion-request route — `https://clothlab.in/account-deletion` (see `app.json` extra). **NOT LIVE — BLOCKED until clothlab.in live (founder step).**
- **Data sold:** No. Data is never sold.

## Account deletion (Play requirement)

In-app deletion available (Account → Delete my account). Public deletion-request URL must be live on clothlab.in before submission — **NOT LIVE — BLOCKED until clothlab.in live (founder step).**

## In-app privacy route (M-22 — verified in code after L4)

- **Account → Policies (also under Support → Legal):** `src/app/account.tsx` links to `/legal` ("Policies →") and `src/app/support.tsx` links to `/legal` ("Privacy Policy · Terms · Cancellation & Refund →"). Both routes verified in code on 2026-12-06 after Lane L4 landed. Earlier docs claimed Account → Legal before the link existed (audit M-22); that claim is now true and this section is the corrected final wording.

## Pre-submission verification (must all be true on submission day)

- [ ] Supabase backend live; HTTPS confirmed end-to-end; RLS leak test passed
- [ ] SMS provider + India DLT live; OTP hashing/rate-limit verified server-side
- [ ] Privacy policy URL live on clothlab.in (`app.json` extra `privacyPolicyUrl`) and linked in-app (Account → Policies, also under Support → Legal — both verified in code)
- [ ] Public account-deletion request route live on clothlab.in (`app.json` extra `accountDeletionUrl`)
- [ ] Every row above re-checked against actual backend behaviour (no row copied from this draft unchecked)
- [ ] Final package name confirmed before first upload (see `BUILD_AND_SIGNING.md` — permanent at first upload)

## Official source

- Google Play Data safety form: https://support.google.com/googleplay/android-developer/answer/10787469

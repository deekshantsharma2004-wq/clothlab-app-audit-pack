# Store Reviewer Demo Account Plan (plan only — no real credentials in this repo)

Play and Apple both require working app-access credentials for reviewers: they must be able to log in without a real SMS reaching a personal phone. This file is the PLAN. No real phone number, OTP, or password is written here or anywhere in the repo — actual values go only into Play Console / App Store Connect review notes at submission time, with founder approval.

**Status: CANNOT BE ACTIVATED NOW (C-09).** The reviewer login needs a live backend. Until Supabase + the SMS provider + DLT are connected, there is no server to hold the allowlist and no store submission is possible. This plan is connect-ready: the exact design and steps below are executed at backend-connect time, not before.

**Single source for public URLs (C-06):** `app.json` → `expo.extra.privacyPolicyUrl` = `https://clothlab.in/privacy-policy` and `expo.extra.accountDeletionUrl` = `https://clothlab.in/account-deletion`. **Both are NOT LIVE — BLOCKED until clothlab.in live (founder step).**

## Server-side reviewer allowlist — design (activate at connect time only)

1. **Dedicated reviewer number:** one founder-owned SIM/number reserved for store review — never a customer number, never the founder's personal number if avoidable. Founder picks the number at connect time.
2. **Server-side test OTP allowlist (connect-ready design):**
   - Store the reviewer phone number in a server-only allowlist (Supabase table or server env, service-role only — never in app code, never in `EXPO_PUBLIC_*`, never as a client flag).
   - The server OTP endpoint checks the allowlist first: if the requesting number matches exactly, accept the founder-set fixed test OTP (stored hashed server-side, e.g. HMAC like real OTPs) instead of sending an SMS. Every other number follows the normal SMS path.
   - Rate-limit and audit-log reviewer logins exactly like real logins (same per-phone/IP/global caps; write an `audit_log` row per reviewer login).
   - The allowlist must contain exactly one number. Adding a second number, or enabling the test OTP for any other number, is a security defect — review the allowlist contents before every submission.
   - Provide a server-side kill switch: removing the number from the allowlist immediately disables the test OTP without an app update.
3. **Seeded account content:** saved Jaipur address (demo address, not a real customer's), one delivered sample order, one in-progress order — so timeline, repeat order, and cancel flows are all visible to the reviewer. Seed via server/admin tooling at connect time; never seed real customer data.
4. **Where credentials live:** Play Console "App access" instructions + App Store Connect "App Review Information" notes only. Step-by-step notes for the reviewer: how to log in, where the seeded orders are, how to place a test order, and that payment is Cash/UPI on delivery (no card needed).
5. **After approval:** keep the account for future update reviews; rotate the test OTP if it ever leaks; never use the reviewer account for real orders.

## Exact steps at connect time (in order)

1. Backend live (Supabase + server OTP endpoint + SMS provider + DLT) and leak test passed.
2. Founder picks the reviewer SIM number and approves the test OTP value (value set server-side only; never written in chat or repo).
3. Implement the server allowlist check in the OTP endpoint (design above); add tests: reviewer number + test OTP succeeds, reviewer number + wrong OTP fails, any other number + test OTP fails, rate limits still apply.
4. Seed the reviewer account (demo address, one delivered order, one in-progress order) and verify the full reviewer journey on a production build: login → browse → basket → slot → confirm → timeline → repeat/cancel.
5. Enter the number + test OTP + step-by-step notes into Play Console App access and App Store Connect App Review Information (consoles only).
6. Submit. After approval, keep the allowlist active for update reviews; rotate the test OTP on any suspected leak.

## Current pilot state (honest status)

The pilot build supports a test-mode OTP (code shown on screen when no SMS provider is configured and the build is not production). Production builds refuse login without a provider. The reviewer allowlist above is therefore a BACKEND task: it can only be switched on once Supabase + the SMS provider + DLT are live. Until then this plan cannot be activated — which also means no store submission before the backend gate closes.

## Review notes template (fill at submission time, values never committed)

```
App access: log in with phone number [REVIEWER NUMBER] and OTP [TEST CODE].
The account contains one delivered order and one in-progress order.
To test ordering: Home → pick a service → add items → Basket → choose a pickup slot → confirm.
Payment is Cash/UPI on delivery; no card is required.
Support: clothlabdotin@gmail.com
```

## Founder decisions needed

- Which number becomes the reviewer number (founder-owned SIM).
- Test OTP value (set server-side at activation; founder approves, value never written in chat or repo).
- Demo address + seeded order contents for the reviewer account.

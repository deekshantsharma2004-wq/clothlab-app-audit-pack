# Store Reviewer Demo Account Plan — ClothLab app

Status: PLAN ONLY (2026-12-06). Nothing here is live. It activates only when
the founder's Supabase + SMS backend is connected AND a store submission is
being prepared. Summary for the founder is in `CONNECTIONS_GUIDE_HINDI.md`
(परिशिष्ट).

## Problem

Google Play and Apple reviewers must be able to log in and test the full
order flow. Real OTP login needs a real Indian mobile receiving a real SMS —
reviewers (often outside India) cannot do that. Both stores accept a demo
account with fixed credentials declared in the review notes, provided the
demo path cannot be abused by the public.

## Plan

1. **Dedicated reviewer number.** One fixed 10-digit number reserved ONLY for
   store review (never a real customer's number, never the founder's personal
   number, never published anywhere in the app or listing).
2. **Fixed OTP, reviewer build only.** The server OTP endpoint checks a
   server-side flag `REVIEWER_MODE` (server secret, default OFF). When ON and
   the phone equals the reviewer number, the endpoint accepts one fixed code
   (stored server-side as an HMAC hash, same as real OTPs — never plaintext,
   never in the app binary) and skips the SMS send. All other numbers follow
   the normal SMS path.
3. **Build gating.** The reviewer build submitted to stores is built with
   `REVIEWER_MODE` enabled on the server for the review window only. The
   production build/config for real users keeps `REVIEWER_MODE` OFF. There is
   no reviewer code path compiled into the app at all — the app only talks to
   the normal OTP endpoint, so there is nothing to extract from the binary.
4. **Sandbox data.** The reviewer account sees a seeded demo profile and demo
   orders (clearly demo data, no real customer rows). RLS keeps it isolated
   like any other customer. Orders placed by the reviewer are tagged demo and
   excluded from real operations/partner queues.
5. **Review notes.** Play Console "App access" and App Store Connect "App
   Review Information" get: reviewer phone number, fixed OTP, and 3–4 lines
   explaining the flow (login → book pickup → see timeline). Credentials are
   entered only in those store consoles by the founder/coordinator — never in
   chat, never in this repo.
6. **Switch-off.** As soon as review passes, `REVIEWER_MODE` is turned OFF on
   the server and the fixed code is rotated. Re-enable only for the next
   submission window. Every enable/disable writes an `audit_log` row.

## Risks (named, with the guard for each)

| Risk | Guard |
|---|---|
| Fixed OTP leaks → anyone can log in as reviewer | Reviewer account holds only demo data; RLS isolation; mode OFF outside review windows; code rotated after each review |
| Reviewer mode accidentally left ON in production | Server flag defaults OFF; launch checklist includes "REVIEWER_MODE off" verification; audit_log entry on every change |
| Reviewer number collides with a real customer | Number reserved in the database with a reviewer flag; real signup on that number is blocked server-side |
| Reviewer orders pollute real operations | Demo tag on reviewer orders; admin queue filters demo out by default |
| Stores reject because demo differs from real flow | Same app build and same screens; only the OTP send step differs server-side — the flow reviewers test is the real flow |
| Fixed code guessed by brute force | Same OTP rate limits apply (5 attempts, 30s cooldown, 5 sends/hour — src/lib/otp.ts parity server-side) |

## Founder gates before this can be used

- Supabase project connected + `scripts/leak-test.mjs` PASS on it.
- MSG91 + DLT live (real OTP path works for real customers first).
- Store developer accounts ready (Play $25 one-time, Apple $99/year —
  fresh-checked 2026-12-06).
- Founder approves the reviewer number + review-window switch on/off each time.

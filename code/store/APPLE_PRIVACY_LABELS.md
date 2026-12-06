# Apple App Privacy Labels (DRAFT, nothing submitted)

Matches the same data types declared in `PLAY_DATA_SAFETY.md`. Declare only what the app actually collects: name, phone, address, order details, session token, admin audit log. No card data (Cash/UPI on delivery only). No email address is collected in-app — there is no email input field in `src/app/`; support email is a `mailto:` link that opens the user's own mail app outside ClothLab, so email is listed under Not collected, not as collected data.

**Single source for public URLs (C-06):** `app.json` → `expo.extra.privacyPolicyUrl` = `https://clothlab.in/privacy-policy` and `expo.extra.accountDeletionUrl` = `https://clothlab.in/account-deletion`. **Both are NOT LIVE — BLOCKED until clothlab.in live (founder step).** No document in this pack claims either URL works today.

**Data used to track you:** None. No tracking, no ads, no data brokers, no advertising identifier.

**Data linked to you:**

| Apple category | Data | Purpose | Code evidence |
|---|---|---|---|
| Contact Info | Name | App Functionality (account, order fulfilment) | `src/lib/store.ts` Profile `name` |
| Contact Info | Phone number | App Functionality (OTP login, order contact) | `src/lib/store.ts` Profile/Session/Order phone |
| Contact Info | Physical address (+ PIN) | App Functionality (pickup & delivery) | `src/lib/store.ts` Address; Order `address`/`pin` |
| Purchases | Order history (items, amounts, slots, status) | App Functionality (order fulfilment, account history) | `src/lib/orders.ts` Order |
| Identifiers | User ID (account, keyed by phone) | App Functionality | `src/lib/store.ts` Profile/Session |
| Identifiers | Session token (authentication token, 90-day multi-session) | App Functionality (keeps user signed in) | `src/lib/store.ts` Session `token`; `src/context/AuthContext.tsx` |
| Other Data | Admin audit log (actor, action, detail, timestamp) — admin-only | App Functionality (operations record) | `src/lib/store.ts` AuditEntry (`cl_audit`); `src/app/admin.tsx` |

**Admin CSV export note:** the admin screen can export a customer list (phone, name, order count) as CSV text (`src/app/admin.tsx` `exportCsv`). This exports data already declared above (Contact Info + Purchases) for internal operations only. It is not a new data type and is not shared with any third party. Declare the underlying types as above; do not add a separate "shared" entry for the export.

**Data not linked to you:** none collected for analytics in this build (no analytics SDK). If an analytics or crash-reporting SDK is added later, update these labels before that build ships.

**Not collected:** email address (never collected in-app), payment info (Cash/UPI on delivery), precise or coarse location (manual address entry; no location permission), contacts, photos or videos, audio, health data, browsing history, search history, diagnostics beyond what Apple collects itself.

## Requirements checklist

- Account deletion available in-app (Account → Delete my account) — Apple requires this for apps with account creation.
- Privacy policy URL must be live (clothlab.in) before submission and linked in-app — **NOT LIVE — BLOCKED until clothlab.in live (founder step).** In-app route (verified in code after L4): **Account → Policies (also under Support → Legal)** — `src/app/account.tsx` → `/legal` and `src/app/support.tsx` → `/legal`.
- Encryption in transit via HTTPS once the Supabase backend is connected — BACKEND-PENDING until verified live (see PLAY_DATA_SAFETY.md).
- Review every row against the live backend before submitting; labels must match actual practice.

## Official source

- Apple App Privacy Details: https://developer.apple.com/app-store/app-privacy-details/

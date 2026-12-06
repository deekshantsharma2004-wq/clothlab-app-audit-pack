# Build, Signing & Submission Notes

> **Package-name warning (M-16) — read first.** Package / bundle ID is `in.clothlab.app` (`app.json` `android.package` + `ios.bundleIdentifier`). **FOUNDER DECISION before first upload:** this identifier becomes **permanent at first Play upload** (and at first App Store submission for iOS). Keep `in.clothlab.app` or change it now; after the first upload it cannot be changed without creating a brand-new listing and losing install history. Do not upload the first AAB/IPA until the founder confirms this name in writing.

**Single source for public URLs (C-06):** `app.json` → `expo.extra.privacyPolicyUrl` = `https://clothlab.in/privacy-policy` and `expo.extra.accountDeletionUrl` = `https://clothlab.in/account-deletion`. **Both are NOT LIVE — BLOCKED until clothlab.in live (founder step).** No submission until both pages are live and verified by fetching them.

## Build route
- Local machine has no Java/Android SDK (verified 2026-12-06) — builds run on **Expo EAS cloud**.
- `eas.json`: `preview` = Android APK (internal testing), `production` = Android AAB + iOS build.
- Needs founder Expo account: `eas login` → `eas build:configure` → `eas build --profile preview --platform android`.
- EAS free tier limits apply (check current limits at build time).

## Version numbers (L-09)

- `app.json` now sets `android.versionCode: 1` and `ios.buildNumber: "1"` (with `version: "1.0.0"`). Both stores require a strictly increasing build number on every upload; reusing `1` will be rejected after the first upload.
- **Auto-increment policy (documented here; `eas.json` change is Lane L1's):** production builds should auto-increment so no upload ever reuses a number. Recommended L1 change: in `eas.json` production profile set `"autoIncrement": true` (EAS increments `versionCode`/`buildNumber` per build and writes the new value back to `app.json`). Until L1 lands that change, increment `versionCode` and `buildNumber` manually in `app.json` before every production build and record the uploaded numbers in the release note. Never edit `eas.json` in this lane.

## Signing key backup (critical — F-03)

- Use **Play App Signing** (Google holds the app signing key; you upload with an upload key). Enrol at first Play Console app creation.
- EAS can manage the Android keystore. **Back it up off-device**: `eas credentials` → download keystore + record passwords in the **founder's password manager**. Losing the keystore before Play App Signing enrolment = cannot update the Play listing ever again.
- **Values never in repo/chat:** keystore passwords, key passwords, and certificate contents must never be written in this repo, in chat, or in any doc. This file records only that a backup must exist — never the values. (Existing local files `credentials.json` + `credentials/clothlab.keystore` are gitignored with `600` permissions; contents were not read in this fix round.)
- Founder verification step: confirm a password-manager entry for the keystore backup exists (yes/no only — never share the value) before the first production upload.
- iOS: Apple distribution certificate + provisioning via EAS/Apple account; keep the Apple ID under founder control with 2FA.

## Target API
- Expo SDK 58 targets current Android/iOS requirements at build time; re-check Play target-API deadline on the submission date and update SDK if needed.

## Founder account steps (C-08 — NOT-FIXABLE-NOW: founder creates accounts)

Nothing can be submitted until these founder steps are done. Fees were verified 2026-12-06; re-check at signup. Never submit under a developer's account — listings must belong to the founder.

### Google Play Console — $25 one-time
- [ ] Founder creates Play Console developer account in his own name (personal account; identity verification with government ID).
- [ ] Founder pays the $25 one-time fee (prepaid cards not accepted).
- [ ] Founder confirms package name `in.clothlab.app` (permanent at first upload — see warning above).
- [ ] Founder enrols in Play App Signing at app creation.
- [ ] Founder backs up the upload keystore in his password manager (values never in repo/chat).
- [ ] **Closed test (new personal accounts):** run a closed test with **at least 12 testers opted in continuously for at least 14 days**, then apply for production access in Play Console. Recruit real testers early (friends/family/colleagues/customers); testers must stay opted in and actually use the app. Official source: https://support.google.com/googleplay/android-developer/answer/14151465?hl=ptBR
- [ ] Complete Play Console requirements before review: privacy policy URL, Data safety form, demo/reviewer login, content rating, target audience. Official source: https://support.google.com/googleplay/android-developer/answer/10788890?hl=en-GB

### Apple Developer Program — $99/year
- [ ] Founder enrols in the Apple Developer Program in his own name ($99/year; Apple Account with 2FA; legal name).
- [ ] Founder creates the app record in App Store Connect with bundle ID `in.clothlab.app` (confirm before first submission — permanent).
- [ ] Founder completes App Privacy Details, age rating questionnaire (draft answers in `LISTING_COPY.md`), and App Review Information with the reviewer login (see `REVIEWER_DEMO_ACCOUNT.md`).
- [ ] iPad note: `ios.supportsTablet` is now `false` in `app.json` (M-19 — phone-first laundry app, no iPad plan), so no iPad screenshots are required. This is reversible before submission; if the founder later wants iPad support, set it back to `true` and add the 13-inch iPad screenshot set.

### Shared gates before any submission
- [ ] Supabase backend live + leak test passed (orders must leave the phone — C-02).
- [ ] SMS provider + India DLT live; server OTP verified on a real phone.
- [ ] Privacy + deletion URLs live on clothlab.in (C-06).
- [ ] Legal drafts approved + grievance officer named (H-20, `LEGAL_DRAFTS.md`).
- [ ] Reviewer demo login activated server-side (C-09, `REVIEWER_DEMO_ACCOUNT.md`).
- [ ] Production AAB + IPA built; production manifest permissions verified (H-16).
- [ ] Store-final screenshots captured from production build on real devices (H-19, `SCREENSHOT_PLAN.md`).

## Pre-submission gates
Backend (Supabase) live + leak test passed · SMS provider + DLT live · privacy URL live on clothlab.in · legal drafts approved + grievance officer named · FLAT 50% cap decided · WhatsApp publish decided · final package name locked · design picked · reviewer demo account ready.

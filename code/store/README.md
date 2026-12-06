# Store Readiness Pack (DRAFT — no submission yet)

Nothing in this folder has been submitted. All legal/policy wording is DRAFT pending founder approval.

**Single source for public URLs (C-06):** `app.json` → `expo.extra.privacyPolicyUrl` = `https://clothlab.in/privacy-policy` and `expo.extra.accountDeletionUrl` = `https://clothlab.in/account-deletion`. **Both are NOT LIVE — BLOCKED until clothlab.in live (founder step).** No doc in this pack claims either URL works today.

| File | What |
|---|---|
| LISTING_COPY.md | App name / short / full description with script-computed character counts, category, tags, age-rating draft answers, official spec sources |
| ASSETS.md | Icon + splash verification evidence (actual px), native ≥1024 requirement, adaptive-icon safe-zone warning, store-ready exports index |
| assets/play-icon-512.png | Play icon 512×512 (verified copy of real logo) |
| assets/apple-icon-1024.png | Apple icon 1024×1024 (PROVISIONAL upscale — replace with native ≥1024 source) |
| assets/feature-graphic-1024x500.png | Play feature graphic 1024×500 (HTML/CSS render, no transparency) |
| assets-src/feature-graphic.html | Feature graphic HTML source |
| SCREENSHOT_PLAN.md | 8-shot screenshot plan: order, captions (≤30 chars), production-build real-device capture method, device sets |
| SCREENSHOT_CHECKLIST.md | Screenshot checklist + official specs |
| PLAY_DATA_SAFETY.md | Google Play Data Safety answers draft (code-verified rows incl. session token, audit log, CSV export; email NOT collected in-app) |
| APPLE_PRIVACY_LABELS.md | Apple App Privacy labels draft (matches Play data types) |
| REVIEWER_DEMO_ACCOUNT.md | Store reviewer test-login plan — server-side allowlist design, connect-time steps (cannot activate until backend live) |
| PERMISSIONS.md | Minimal permissions list — matches `app.json` blockedPermissions exactly |
| BUILD_AND_SIGNING.md | EAS build, version numbers + autoIncrement policy (eas.json change = L1), signing key backup, founder account checklist, package-name warning |
| LEGAL_DRAFTS.md | Privacy/Terms/Refund drafts pointer (same as in-app /legal) + grievance-officer template [FOUNDER TO NAME] + DPDP notice checklist (INTERNAL) |

Founder gates before submission: Expo account, Play Console ($25 one-time), Apple Developer ($99/year), Supabase backend, SMS provider + India DLT, privacy-policy + deletion public URLs (clothlab.in — NOT LIVE), legal keep/remove + grievance officer name/address, FLAT 50% cap, WhatsApp publish, final package name (`in.clothlab.app` — permanent at first upload), design pick, native ≥1024 logo source, reviewer number + test OTP (server-side).

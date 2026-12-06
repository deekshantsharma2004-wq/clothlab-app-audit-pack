# Permissions (minimal — request nothing the ordering flow does not strictly need)

**Single source of truth:** `app.json` → `expo.android.blockedPermissions`. This file must match `app.json` exactly. If they differ, `app.json` wins and this file is wrong — fix this file in the same change.

**Allowed in v1:** `INTERNET` only (normal permission, auto-granted; required for backend API and OTP delivery once the backend is connected). No other Android permission is needed by any shipped feature.

**Explicitly blocked in `app.json` (H-16):**

| Blocked permission (full name in `app.json`) | Why blocked |
|---|---|
| `android.permission.READ_EXTERNAL_STORAGE` | No file/photo access in the ordering flow. App-private storage only (AsyncStorage). |
| `android.permission.WRITE_EXTERNAL_STORAGE` | Same as above. No shared-storage writes. |
| `android.permission.SYSTEM_ALERT_WINDOW` | No overlay feature. Never needed. |
| `android.permission.DUMP` | Debug/dump permission. Never needed in production. |
| `android.permission.VIBRATE` | No vibration/haptics call exists in `src/` (verified by grep 2026-12-06: zero `VIBRATE`/`Haptic`/`vibration` hits). Blocked until a shipped feature needs it. If haptics are added later, remove this block in the same release and update this file. |

These five were found in the preview APK merged manifest (audit H-16) even though the app never requests them — libraries/prebuild add them silently. `blockedPermissions` removes them from the final `AndroidManifest.xml` at prebuild (Expo `tools:node="remove"`).

| Permission | Android | iOS | Used? | Why |
|---|---|---|---|---|
| Internet | `INTERNET` (normal, auto-granted) | n/a | Yes | Backend API, OTP (once backend is connected) |
| Notifications | `POST_NOTIFICATIONS` (runtime, Android 13+) | Push notification entitlement | Not in v1 | Only if order-status pushes are enabled later. Ask in context (e.g. after first order), never at first launch. Adding this later needs a store-listing + privacy-label review. |
| Location (precise/approximate) | — | — | No | Manual address entry. Do not request location in v1. |
| Camera / Photos | — | — | No | Not needed for ordering |
| Contacts | — | — | No | Never |
| SMS read / receive | — | — | No | OTP is typed by the user; never auto-read |
| Storage / files | — | — | No | App-private storage only (AsyncStorage) |
| Microphone | — | — | No | Never |

Rules:
- Every extra permission is a store-review question and a user-trust cost. Add one only with a written reason tied to a shipped feature.
- `app.json` must not declare permissions the app does not use; re-check the merged AndroidManifest / Info.plist from the EAS build before submission (libraries can add permissions silently — e.g. some SDKs add `AD_ID`; if it appears, remove it or declare it honestly in Data Safety).
- No advertising ID collection in v1 (no ads/analytics SDK). If `AD_ID` ever appears in the manifest, Data Safety + Apple labels must be updated in the same release.

## Verification status

- `blockedPermissions` is set in `app.json` (this fix round). **Production AAB merged-manifest verification is NOT-FIXABLE-NOW:** no production build exists yet. Verify with `aapt2 dump badging` / manifest dump on the first production AAB and confirm none of the five blocked permissions (and no surprise permission) remains. Until that check passes, do not claim the shipped manifest is clean.

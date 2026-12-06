# START HERE — ClothLab New App (Pilot)

**What:** Fresh React Native (Expo) customer app for ClothLab, Jaipur laundry-tech. Same-ditto to the inspected old app (6 services / 155 items) + extras (calculator, stain guide, order timeline). Built 2026-12-06 on founder order.

**Why:** Old app code belongs to BinaryCoders/Kushal Sharma and is not with us. This rebuild puts the app fully under the founder's control.

**Where things live:**
- App code: `src/app/` (Expo Router screens), `src/lib/pricing.ts` (locked pricing rules), `src/data/catalogue.json` (safe seed, 155 items)
- Backend draft: `supabase/schema.sql` (not connected)
- Build config: `app.json`, `eas.json` (EAS cloud route; no local SDK)
- Checks: `npm run check`, `npm run typecheck`

**Read next:** STATUS.md → DECISIONS.md → MISTAKES.md

**Founder gates before anything live:** design look pick, Expo account (EAS APK), Play Console + Apple Developer accounts, Supabase connect, WhatsApp publish yes/no, FLAT 50% cap, final package name.

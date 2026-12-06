# POSSIBLE MISTAKES — ClothLab New App (written before build, per founder rule)

1. **Secret leak via data.json** — file holds sessionSecret/accounts/otps/orders. Guard: extractor copies only services/offers/faqs/public settings; grep check = 0 hits before push.
2. **WhatsApp number publish** — number exists in old app/settings; publish decision pending. Guard: env placeholder only, never hardcoded.
3. **Invented FLAT 50% cap** — cap unknown. Guard: code has percent only, README/STATUS flag it.
4. **₹29 / per-kg / fake services** (Wash & Fold, Express, packs, wallet) — none exist in real app. Guard: seed-only data + count check.
5. **Fake-live claims** — payment/backend/reviews must never look live. Guard: pilot copy states "not connected yet"; no ratings anywhere.
6. **Catalogue drift** — app seed vs website data mismatch. Guard: triple count check (155 = 155 = README).
7. **XtraSaver boundary bug** — ₹498 vs ₹499, fee ₹197 vs ₹198. Guard: boundary unit checks in scripts/check-pricing.mjs.
8. **Old developer's package name** — reusing it would clash on Play Store. Guard: new placeholder + founder decision flag.
9. **Steam Iron artwork** — none exists in APK; fabricating one would be false. Guard: no service artwork invented; icon-only UI.
10. **Absence framing** — never "no shop/outlet" copy. Guard: positive coverage framing (Jaipur home pickup & delivery).
11. **Pushing binary/secret files to GitHub** — snapshot push is UTF-8 only; PNG icons excluded from push manifest and noted. Guard: explicit manifest + read-back grep.

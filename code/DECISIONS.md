# DECISIONS — ClothLab New App

- 2026-12-06 — **Fresh build, not a copy:** old app code is BinaryCoders'; only the inspected APK data (prices/services/logic) is reused. Reason: founder control + no third-party code.
- 2026-12-06 — **Expo Router** (file-based, `src/app/`) over manual React Navigation. Reason: house rule for this Expo template + typed routes + web export for screenshot QA.
- 2026-12-06 — **Backend = Supabase-ready abstraction** under founder's own account later. Old Firebase 'cloth-lab' owner unverified — not connected.
- 2026-12-06 — **Package placeholder `in.clothlab.app`** (Android + iOS). Old `com.clothlab.app` belongs to previous developer. Founder to confirm final package.
- 2026-12-06 — **EAS cloud builds** (preview APK / production AAB+IPA). Local machine verified: no Java/Android SDK.
- 2026-12-06 — **No live anything in pilot:** no payment, no order submission, no backend keys. Review screen says so honestly.
- Locked from old app (not new decisions): ₹30 Wash & Iron (₹29 banned), per-piece pricing (Shoe per pair, Carpet per sq ft), XtraSaver ₹499+, small fee ₹30 <₹198, slots 10–8 / 60-min lead / 4 days, Jaipur 20 km, 24–48 hrs.
- 2026-12-06 (expansion) — **Slots corrected to five 2-hour windows** (website orderutil.js TIME_SLOTS parity); pilot hourly slots were wrong and are replaced.
- 2026-12-06 — **Promo tie-break XtraSaver > promo > offer**, strictly-larger wins (website parity). Promo pct validated 1–90.
- 2026-12-06 — **Local-first pilot store** (AsyncStorage) with Supabase-identical shapes; production swaps the store layer for Supabase. Prices always recomputed from catalogue, never trusted from client.
- 2026-12-06 — **Payment = Cash/UPI on delivery only.** No advance, no card data ever.
- 2026-12-06 — **GitHub repo creation blocked** (403 integration). Founder creates private repo + selects it for Muse app; push manifest prepared and secret-scanned.

# Store Listing Copy — ClothLab (DRAFT, nothing submitted)

Package: `in.clothlab.app` — **FOUNDER DECISION before first upload:** the package name becomes permanent at first Play upload (and the iOS bundle ID at first App Store submission). Keep `in.clothlab.app` or change it before the first AAB/IPA upload; it cannot be changed afterwards without a new listing. The old `com.clothlab.app` belongs to the previous developer and is never used. See `BUILD_AND_SIGNING.md`.

All copy below uses verified facts only. No ratings, reviews, download counts, or user counts are claimed anywhere in this pack. FLAT 50% cap is UNKNOWN — copy says "terms apply" and never invents a cap amount. WhatsApp number is omitted (publish decision pending). Legal promises (re-clean, damage, grievance timelines) are DRAFT pending founder legal approval and are deliberately NOT stated as final promises in listing copy.

Character counts computed by script (Python `len()`) on 2026-12-06 (L5 fix round re-count). Limits per official Play/Apple specs (official sources at bottom).

**Single source for public URLs (C-06):** `app.json` → `expo.extra.privacyPolicyUrl` = `https://clothlab.in/privacy-policy` and `expo.extra.accountDeletionUrl` = `https://clothlab.in/account-deletion`. **Both are NOT LIVE — BLOCKED until clothlab.in live (founder step).** Do not submit until both pages are live and verified.

## App name (limit 30 chars)

```
ClothLab: Laundry Jaipur
```

**Count: 24 / 30 chars — PASS**

## Short description (limit 80 chars)

```
Laundry pickup & delivery in Jaipur. Wash & Iron from ₹30. Back in 24-48 hrs.
```

**Count: 77 / 80 chars — PASS**

## Full description (limit 4000 chars)

```
ClothLab is Jaipur's doorstep laundry service. Book a pickup slot in the app, hand over your clothes, and get them back clean in 24-48 hours. Pickup and delivery are free across Jaipur within 20 km.

SERVICES AND PRICES (per piece, published in the app)
- Wash & Iron: from ₹30 per piece
- Steam Iron: from ₹15 per piece
- Dry Cleaning: from ₹35 per piece
- Shoe Cleaning: from ₹300 per pair
- Bed & Bath: from ₹85 per piece
- Household Cleaning: from ₹50 per piece

Browse 155 items with per-piece prices before you order. You pay per piece, never by weight: the price of every item is shown in the app.

HOW IT WORKS
1. Pick a service and add items to your basket. The app shows a running estimate.
2. Choose a pickup slot between 10 AM and 8 PM. You can book up to 4 days ahead.
3. We collect your clothes at your doorstep. Items are counted at pickup and your final bill is confirmed on the actual count.
4. Track your order in the app: picked up, in cleaning, ready, and out for delivery.
5. Pay at delivery by Cash or UPI. No advance payment is needed.

OFFERS
- FLAT 50% OFF on your first 3 orders (terms apply).
- XtraSaver prices apply on baskets of ₹499+, or FLAT 50% on your first 3 orders — whichever saves you more. Offers never stack; the single best saving is applied automatically.
- A small-order fee of ₹30 applies on orders below ₹198.

WHY CLOTHLAB
- Free pickup and delivery in Jaipur within 20 km
- Back in 24-48 hours
- Transparent per-piece pricing for 155 items
- Pickup slots from 10 AM to 8 PM, bookable 4 days ahead
- Order timeline in the app, from pickup to delivery
- Price calculator to estimate your bill before ordering
- Stain guide with care tips for common stains
- Pay Cash or UPI on delivery

SUPPORT
Email: clothlabdotin@gmail.com

ClothLab serves Jaipur. Prices shown are per piece unless stated per pair. The final bill is confirmed after counting at pickup.
```

**Count: 1900 / 4000 chars — PASS**

XtraSaver wording truth check (M-20): `src/lib/pricing.ts` applies XtraSaver only when the regular-price basket is ₹499 or more, computes FLAT 50% (first 3 orders) and any promo separately, and applies only the single largest saving (tie-break: XtraSaver, then promo, then offer). Offers never stack. The listing sentence above states exactly that best-saving-wins behaviour and invents no cap.

Notes for the submitter:
- If the FLAT 50% cap is decided before submission, add the exact cap wording here and in the in-app offer terms; until then keep "(terms apply)" with no invented amount.
- If the WhatsApp publish decision is approved, a support line may be added; until then support contact is email only.
- Re-check every price against the live catalogue on submission day (prices must match the app).

## Category suggestion

- **Google Play:** Lifestyle (laundry / local services). Alternative considered: "House & Home" — Lifestyle is the standard fit for on-demand laundry apps.
- **Apple App Store:** Lifestyle (primary), Utilities (secondary, optional).

## Tags / keywords (Play tags, max 5)

laundry, wash and iron, dry cleaning, laundry pickup Jaipur, steam iron

Apple keywords field (100 chars, comma-separated, no spaces needed):
`laundry,wash,iron,dry cleaning,jaipur,pickup,delivery,steam iron,shoe cleaning`

## Support contact for listing

- Support email: clothlabdotin@gmail.com
- Privacy policy URL: `https://clothlab.in/privacy-policy` (single source: `app.json` extra `privacyPolicyUrl`) — **NOT LIVE — BLOCKED until clothlab.in live (founder step).** The same policy must also be reachable inside the app. In-app route (verified in code after L4): **Account → Policies (also under Support → Legal)** — `src/app/account.tsx` → `/legal` ("Policies →") and `src/app/support.tsx` → `/legal`.

## Age rating — questionnaire answers drafted (M-18)

Draft answers for both stores. Final rating is generated by each store from the submitted questionnaire; do not claim a rating in listing copy.

**Google Play (IARC content rating + target audience):**
- App category: Lifestyle / local services. No game content.
- Violence, sexual content, profanity, controlled substances, gambling: **None** — the app contains no such content, media, or user-generated public content.
- User-generated content: **No public UGC.** Customers enter name, address, and order items for fulfilment only; nothing is published to other users.
- Location sharing: **No.** Manual address entry only; no location permission.
- Digital purchases: **No in-app purchases.** Payment is Cash/UPI on delivery, outside the app.
- Target audience: **18 and over** for ordering (Terms require 18+ to place an order — `src/app/legal.tsx`). The app is not directed at children and collects no children's data. Note: the 18+ term is a contractual term; there is no in-app age gate in v1 — declare honestly in the questionnaire and do not claim an age-verification feature that does not exist.

**Apple (age rating questionnaire):**
- All content descriptors (violence, sexual content, profanity, horror, alcohol/tobacco/drugs, gambling, unrestricted web access, social media, user-generated content, shared location, dating): **None / No** — none present in the app.
- Expected outcome with all-None answers: lowest rating band (4+ on Apple's scale). The 18+ ordering term does not by itself raise the content rating; if the founder wants a higher store rating to match the 18+ term, that is a founder decision to override upward in App Store Connect — record the choice at submission, do not invent it here.
- Official reference: https://developer.apple.com/help/app-store-connect/reference/age-ratings-values-and-definitions

## Spec sources — official only (L-08)

Third-party blog citations have been removed. Use only these official pages; re-check them on submission day because limits change.

- Google Play preview assets (icon, feature graphic, screenshots, descriptions): https://support.google.com/googleplay/android-developer/answer/9866151?hl=en-GB
- Google Play Data safety form: https://support.google.com/googleplay/android-developer/answer/10787469
- Google Play closed testing for new personal accounts (12 testers × 14 days): https://support.google.com/googleplay/android-developer/answer/14151465?hl=ptBR
- Google Play Console requirements (privacy policy, Data safety, demo account): https://support.google.com/googleplay/android-developer/answer/10788890?hl=en-GB
- Apple screenshot specifications: https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications/
- Apple App Privacy Details: https://developer.apple.com/app-store/app-privacy-details/
- Apple age ratings values and definitions: https://developer.apple.com/help/app-store-connect/reference/age-ratings-values-and-definitions
- Expo app config reference (`blockedPermissions`, `versionCode`, `buildNumber`): https://docs.expo.dev/versions/v55.0.0/config/app/

Key specs applied: app name ≤30 chars; short description ≤80; full description ≤4000; icon 512×512 PNG ≤1024 KB; feature graphic 1024×500 JPG/PNG (required, no transparency); phone screenshots min 2, max 8, 320–3840 px; Data Safety section mandatory; privacy policy URL required (listing + in-app); reviewer app-access credentials required in review notes.

# SCREENSHOT INDEX — ClothLab App

Total images: **51** (25 customer + 26 admin). Every image is listed below.

## WHICH BUILD are these screenshots of?

- **Admin screenshots (`admin/`, 26 PNGs):** CURRENT build — Admin v2 "Option 3 Warm Boutique" (local commit `2b37656`, Guardian PASS 2026-12-06). This is the same code as pilot APK v2 (EAS build `1dd921e9`, 2026-12-06 22:18 IST).
- **Customer screenshots (`customer/`, 25 PNGs):** taken 2026-12-06 during the full independent audit, just BEFORE the Admin v2 rebuild. Since then the customer app changed only in two small ways: login screen wording (mode-aware) and order-code generation (CSPRNG). Layouts, prices and flows shown are current.
- **One exception:** `customer/admin-OLD-BUILD-pre-v2-393.png` shows the OLD admin (pre-v2) — kept only so the change is visible. Do not judge the current admin by it; use `admin/` folder instead.
- **Test data note:** Admin screenshots contain ONE test order created only for checking (labelled in screens as a normal order). The real app starts empty. No real customer data anywhere.

Sizes: phone = 360 / 393 / 430 px wide; laptop = 1440 px. "Safarifold" = checked against iPhone Safari with browser bars visible (nothing important hidden under the bar).

---

## Customer app (25 images)

| File | Screen | What is shown / what to look at |
|---|---|---|
| home-393.png | Home (phone) | Top: ClothLab logo + Jaipur pickup promise. 6 service cards with real starting prices (Wash & Iron ₹30, Steam Iron ₹15, Dry Cleaning ₹35, Shoe ₹300). Offer strip. Bottom navigation. Look at: price honesty, tap-target sizes, hierarchy. |
| home-360.png | Home (small phone) | Same home at 360px — checks nothing breaks/overlaps on narrow phones. |
| home-430.png | Home (large phone) | Same home at 430px — spacing should stretch cleanly, no stretched text. |
| home-393-safarifold.png | Home (Safari fold) | Home with iPhone Safari bars — key content (CTA, prices) stays above the browser bar. |
| service-washiron-393.png | Wash & Iron price list | 10 items with per-piece prices (₹30 locked), quantity steppers, running estimate bar at bottom. Look at: price clarity, stepper usability. |
| service-washiron-360.png | Wash & Iron (small phone) | Narrow-width check of the same list. |
| service-washiron-430.png | Wash & Iron (large phone) | Wide-width check of the same list. |
| service-dryclean-393.png | Dry Cleaning price list | 107 items in groups (Men/Women/Kids…) with group chips — same item name in different groups has different prices (Kids ₹90 vs Women ₹100). Look at: grouping, search, price correctness. |
| service-393-safarifold.png | Service list (Safari fold) | Estimate bar and steppers stay reachable above Safari bar. |
| basket-393.png | Basket (Step 1 of 3) | Chosen items, quantities, promo code box, price summary (subtotal, saving, small-order fee if under ₹198). Look at: bill maths transparency. |
| basket-360.png | Basket (small phone) | Narrow-width check. |
| basket-393-safarifold.png | Basket (Safari fold) | Continue button visible above Safari bar. |
| slots-393.png | Pickup slots (Step 2 of 3) | Five 2-hour windows (10 AM–8 PM), date picker up to 4 days ahead. Look at: slot clarity, 60-min lead rule visible. |
| slots-360.png | Slots (small phone) | Narrow-width check. |
| review-393.png | Review / Book Pickup (Step 3 of 3) | Full order summary before booking: items, address, slot, final estimate, "Cash/UPI on delivery" note. Look at: total shown = total saved (single-source pricing). |
| login-393.png | Login | Phone number entry for OTP login. Wording is mode-aware (says test code only in pilot builds). Look at: honesty of copy, input size ≥16px (no iOS zoom). |
| login-360.png | Login (small phone) | Narrow-width check. |
| otp-393.png | OTP entry | 6-digit code boxes, resend timer (30s cooldown). Look at: code entry UX, error states. |
| myorders-393.png | My Orders | Customer's order list with status chips and order codes. |
| timeline-393.png | Order timeline | 5 friendly stages: Pickup Booked → Picked Up → Cleaning → Ready → Delivered, with honest "Pilot preview" label. Look at: stage clarity for non-tech users. |
| account-393.png | Account | Profile, saved addresses, data export, account deletion options. |
| calculator-393.png | Price Calculator | Estimate tool (feature-toggle controlled — disappears fully when toggled OFF in Admin). |
| stain-guide-393.png | Stain Guide | Care content screen (also toggle-controlled). **Note (2026-12-06 pack check): this PNG was not captured in the audit run and is not present in this folder — row kept for completeness; judge the screen from the toggle screenshots in `admin/` instead.** |
| support-393.png | Support | Help/contact screen. No WhatsApp number shown (publish decision pending — by design). |
| partner-393.png | Partner | Partner role screen: assigned pickups/deliveries, clothes-count entry at pickup, mark delivered (pilot identity honestly labelled). |
| admin-OLD-BUILD-pre-v2-393.png | OLD Admin (pre-v2) | The admin BEFORE the Option 3 rebuild — for comparison only. Current admin is in `admin/` folder. |

## Admin — Option 3 Warm Boutique, current build (26 images)

| File | Screen | What is shown / what to look at |
|---|---|---|
| dashboard-laptop.png | Dashboard (laptop) | Deep-green sidebar (collapsible), top bar with search + "Setup pending" badge. "Today at the lab" summary lines (no giant zeros — founder-ordered fix), order pipeline as small stage chips (7 stages), today's pickup slots. One QA test order visible. Look at: sober data display, honest empty states. |
| dashboard-phone.png | Dashboard (phone) | Same dashboard on phone — sidebar becomes a drawer. |
| dashboard-rail-laptop.png | Dashboard, sidebar collapsed | Sidebar shrunk to icon rail (slide in/out, state remembered). Look at: rail usability, content width gain. |
| drawer-open-phone.png | Phone drawer open | Mobile navigation drawer over content. Look at: tap targets, close behaviour. |
| orders-laptop.png | Orders inbox | Order list with status filter chips + search, "Needs accept" queue. Look at: accept/reject workflow entry. |
| orders-phone.png | Orders (phone) | Phone layout of the inbox. |
| order-detail-laptop.png | Order detail | Full client detail (name, masked phone, address), items, bill maths (e.g. 4×₹30 + ₹250 = ₹370), 7-stage timeline, Accept/Reject buttons (reject requires a reason), final-bill entry, partner assign. Look at: everything needed to decide in one screen. |
| order-detail-phone.png | Order detail (phone) | Phone layout of the same. |
| invoices-laptop.png | Invoices | Order bills list (Cash/UPI on delivery; final bill confirmed at pickup counting). |
| invoices-phone.png | Invoices (phone) | Phone layout. |
| contacts-laptop.png | Contacts | Customer list with masked phone numbers + CSV export. Look at: privacy masking. |
| contacts-phone.png | Contacts (phone) | Phone layout. |
| reports-laptop.png | Reports | Service-wise revenue (6 services) + repeat customers from real local data; honest "No data yet" chart when empty. Look at: no fake numbers. |
| reports-phone.png | Reports (phone) | Phone layout. |
| manage-prices-laptop.png | Manage → Price List | All 155 items as stitched care-label cards, prices locked (₹30 Wash & Iron). Look at: price editing safeguards, search. |
| manage-prices-phone.png | Price List (phone) | Phone layout. |
| manage-slots-laptop.png | Manage → Pickup Slots | Slot window settings (five 2-hour windows, 10 AM–8 PM). |
| manage-slots-phone.png | Slots (phone) | Phone layout. |
| manage-promos-laptop.png | Manage → Promo Codes | Promo CRUD with date windows enforced (expired promos rejected). |
| manage-promos-phone.png | Promos (phone) | Phone layout. |
| manage-toggles-laptop.png | Manage → Feature Toggles | Calculator/Stain Guide/offer toggles. OFF = feature fully absent from customer app. Look at: safe-default behaviour. |
| manage-toggles-phone.png | Toggles (phone) | Phone layout. |
| manage-audit-laptop.png | Manage → Audit Log | Admin action history (who did what, when). |
| manage-audit-phone.png | Audit Log (phone) | Phone layout. |
| social-laptop.png | Social & Automation | Connect-ready cards: Meta (FB/IG), WhatsApp official API, LinkedIn — all honestly "Setup pending / nothing live yet". Look at: no fake-live claims. |
| social-phone.png | Social (phone) | Phone layout. |

## How to use these in an audit

1. Judge the **current** app from `admin/` (current build) + `customer/` (current except login wording + order codes).
2. Prices in screenshots are the REAL locked prices — flag any mismatch you spot against PROJECT_DETAILS.md.
3. Empty states (0 orders, "No data yet") are intentional and honest — the backend is not connected yet; judge the empty-state design, not missing data.

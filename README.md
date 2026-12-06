# ClothLab App — Complete Project Pack (GitHub edition, 2026-12-06)

**Start here:** [`00_AIM_GOAL_AND_OPERATIONS.md`](00_AIM_GOAL_AND_OPERATIONS.md) —
what this project is, its aim and goal, and how the business operates day to day.

This repository is the **complete audit pack** for the ClothLab mobile app (customer
app + Admin panel + Partner role, Expo SDK 58 / React Native / TypeScript), prepared
so an external reviewer can audit the entire project — screens, code, logic, rules
and status — from browsable real files, without needing the running app.

## Build identity (exactly what this pack describes)

- **Code commit:** `bb1a777` (includes Admin v2 "Option 3 Warm Boutique", `2b37656`)
- **Pilot APK v2:** EAS cloud build `1dd921e9-5532-40e2-b543-1489234bcd70`, finished
  2026-12-06 22:18 IST (the APK binary is delivered separately, not in this repo)
- **Verification at this commit:** 373 automated checks PASS / 0 FAIL, TypeScript
  PASS, lint clean — independently re-run by a Guardian checker on 2026-12-06
- **Honest state:** code-complete and deploy-ready, **NOT live yet**. The backend
  (Supabase), SMS, social integrations and store accounts are **not connected yet —
  by design**. The code is connect-ready: each integration activates with one owner
  account step (see the roadmap in `00_AIM_GOAL_AND_OPERATIONS.md` §5 and the connect
  table in `docs/PROJECT_DETAILS.md` §9). Nothing in the app claims to be live when
  it is not.

## What's inside

| Path | Contents |
|---|---|
| [`00_AIM_GOAL_AND_OPERATIONS.md`](00_AIM_GOAL_AND_OPERATIONS.md) | Aim, goal, day-to-day operations, connect roadmap, success/kill criteria |
| [`screenshots/`](screenshots/) | 51 PNGs — `customer/` (25) and `admin/` (26), with [`SCREENSHOT_INDEX.md`](screenshots/SCREENSHOT_INDEX.md) explaining every image |
| [`code/`](code/) | Full source tree (104 tracked files from `git archive HEAD`) |
| [`docs/PROJECT_DETAILS.md`](docs/PROJECT_DETAILS.md) | Complete brief: catalogue, pricing algorithm, order flow, OTP specs, sync design, rules, status, pending decisions |
| [`docs/CODE_MAP.md`](docs/CODE_MAP.md) | Where pricing, OTP, sync, admin and schema logic lives in `code/` |
| [`docs/CHATGPT_AUDIT_PROMPT.md`](docs/CHATGPT_AUDIT_PROMPT.md) | Ready-to-paste external audit prompt |

**Redactions (public-pack copy only):** (1) `code/scripts/check-counts.mjs` contains a
banned-strings guard list — one 5-digit fragment in that list (part of a private phone
number) is replaced here with `92XXX` and marked with a comment. (2) The owner's
personal name and GitHub handle are replaced with "the founder/owner" / "the owner's
private repo" in `docs/PROJECT_DETAILS.md`, `code/START_HERE.md`, `code/STATUS.md` and
`code/audit-2026-12-06/MASTER_AUDIT_REPORT.md`. The private originals are unchanged;
everything else in `code/` is byte-identical to commit `bb1a777`.

**Deliberately NOT in this repo:** signing keystore, `credentials.json`, any
keys/tokens (none exist yet — nothing is connected), built APK binaries,
`node_modules`, build outputs, and real customer data (there is none; Admin
screenshots show one QA test order, labelled in the index).

## Screenshot gallery

Admin screenshots are the **current** build (Option 3 Warm Boutique). Customer
screenshots were taken during the 2026-12-06 independent audit, just before the Admin
rebuild; since then the customer app changed only in login wording and order-code
generation — layouts, prices and flows shown are current. One exception:
`customer/admin-OLD-BUILD-pre-v2-393.png` shows the old admin, kept only so the
change is visible. Full explanations: [`screenshots/SCREENSHOT_INDEX.md`](screenshots/SCREENSHOT_INDEX.md).

### Customer app (25)

**Home (phone)** — `home-393.png`

![Home (phone)](screenshots/customer/home-393.png)

_Top: ClothLab logo + Jaipur pickup promise. 6 service cards with real starting prices (Wash & Iron ₹30, Steam Iron ₹15, Dry Cleaning ₹35, Shoe ₹300). Offer strip. Bottom navigation. Look at: price honesty, tap-target sizes, hierarchy._

**Home (small phone)** — `home-360.png`

![Home (small phone)](screenshots/customer/home-360.png)

_Same home at 360px — checks nothing breaks/overlaps on narrow phones._

**Home (large phone)** — `home-430.png`

![Home (large phone)](screenshots/customer/home-430.png)

_Same home at 430px — spacing should stretch cleanly, no stretched text._

**Home (Safari fold)** — `home-393-safarifold.png`

![Home (Safari fold)](screenshots/customer/home-393-safarifold.png)

_Home with iPhone Safari bars — key content (CTA, prices) stays above the browser bar._

**Wash & Iron price list** — `service-washiron-393.png`

![Wash & Iron price list](screenshots/customer/service-washiron-393.png)

_10 items with per-piece prices (₹30 locked), quantity steppers, running estimate bar at bottom. Look at: price clarity, stepper usability._

**Wash & Iron (small phone)** — `service-washiron-360.png`

![Wash & Iron (small phone)](screenshots/customer/service-washiron-360.png)

_Narrow-width check of the same list._

**Wash & Iron (large phone)** — `service-washiron-430.png`

![Wash & Iron (large phone)](screenshots/customer/service-washiron-430.png)

_Wide-width check of the same list._

**Dry Cleaning price list** — `service-dryclean-393.png`

![Dry Cleaning price list](screenshots/customer/service-dryclean-393.png)

_107 items in groups (Men/Women/Kids…) with group chips — same item name in different groups has different prices (Kids ₹90 vs Women ₹100). Look at: grouping, search, price correctness._

**Service list (Safari fold)** — `service-393-safarifold.png`

![Service list (Safari fold)](screenshots/customer/service-393-safarifold.png)

_Estimate bar and steppers stay reachable above Safari bar._

**Basket (Step 1 of 3)** — `basket-393.png`

![Basket (Step 1 of 3)](screenshots/customer/basket-393.png)

_Chosen items, quantities, promo code box, price summary (subtotal, saving, small-order fee if under ₹198). Look at: bill maths transparency._

**Basket (small phone)** — `basket-360.png`

![Basket (small phone)](screenshots/customer/basket-360.png)

_Narrow-width check._

**Basket (Safari fold)** — `basket-393-safarifold.png`

![Basket (Safari fold)](screenshots/customer/basket-393-safarifold.png)

_Continue button visible above Safari bar._

**Pickup slots (Step 2 of 3)** — `slots-393.png`

![Pickup slots (Step 2 of 3)](screenshots/customer/slots-393.png)

_Five 2-hour windows (10 AM–8 PM), date picker up to 4 days ahead. Look at: slot clarity, 60-min lead rule visible._

**Slots (small phone)** — `slots-360.png`

![Slots (small phone)](screenshots/customer/slots-360.png)

_Narrow-width check._

**Review / Book Pickup (Step 3 of 3)** — `review-393.png`

![Review / Book Pickup (Step 3 of 3)](screenshots/customer/review-393.png)

_Full order summary before booking: items, address, slot, final estimate, "Cash/UPI on delivery" note. Look at: total shown = total saved (single-source pricing)._

**Login** — `login-393.png`

![Login](screenshots/customer/login-393.png)

_Phone number entry for OTP login. Wording is mode-aware (says test code only in pilot builds). Look at: honesty of copy, input size ≥16px (no iOS zoom)._

**Login (small phone)** — `login-360.png`

![Login (small phone)](screenshots/customer/login-360.png)

_Narrow-width check._

**OTP entry** — `otp-393.png`

![OTP entry](screenshots/customer/otp-393.png)

_6-digit code boxes, resend timer (30s cooldown). Look at: code entry UX, error states._

**My Orders** — `myorders-393.png`

![My Orders](screenshots/customer/myorders-393.png)

_Customer's order list with status chips and order codes._

**Order timeline** — `timeline-393.png`

![Order timeline](screenshots/customer/timeline-393.png)

_5 friendly stages: Pickup Booked → Picked Up → Cleaning → Ready → Delivered, with honest "Pilot preview" label. Look at: stage clarity for non-tech users._

**Account** — `account-393.png`

![Account](screenshots/customer/account-393.png)

_Profile, saved addresses, data export, account deletion options._

**Price Calculator** — `calculator-393.png`

![Price Calculator](screenshots/customer/calculator-393.png)

_Estimate tool (feature-toggle controlled — disappears fully when toggled OFF in Admin)._

**Support** — `support-393.png`

![Support](screenshots/customer/support-393.png)

_Help/contact screen. No WhatsApp number shown (publish decision pending — by design)._

**Partner** — `partner-393.png`

![Partner](screenshots/customer/partner-393.png)

_Partner role screen: assigned pickups/deliveries and clothes-count entry (one hardcoded "partner-1" pilot identity, honestly labelled — real partner accounts come with Supabase Auth)._

**OLD Admin (pre-v2)** — `admin-OLD-BUILD-pre-v2-393.png`

![OLD Admin (pre-v2)](screenshots/customer/admin-OLD-BUILD-pre-v2-393.png)

_The admin BEFORE the Option 3 rebuild — for comparison only. Current admin is in the `admin/` folder._

### Admin — Option 3 Warm Boutique, current build (26)

**Dashboard (laptop)** — `dashboard-laptop.png`

![Dashboard (laptop)](screenshots/admin/dashboard-laptop.png)

_Deep-green sidebar (collapsible), top bar with search + "Setup pending" badge. "Today at the lab" summary lines (no giant zeros — founder-ordered fix), order pipeline as small stage chips (7 stages), today's pickup slots. One QA test order visible. Look at: sober data display, honest empty states._

**Dashboard (phone)** — `dashboard-phone.png`

![Dashboard (phone)](screenshots/admin/dashboard-phone.png)

_Same dashboard on phone — sidebar becomes a drawer._

**Dashboard, sidebar collapsed** — `dashboard-rail-laptop.png`

![Dashboard, sidebar collapsed](screenshots/admin/dashboard-rail-laptop.png)

_Sidebar shrunk to icon rail (slide in/out, state remembered). Look at: rail usability, content width gain._

**Phone drawer open** — `drawer-open-phone.png`

![Phone drawer open](screenshots/admin/drawer-open-phone.png)

_Mobile navigation drawer over content. Look at: tap targets, close behaviour._

**Orders inbox** — `orders-laptop.png`

![Orders inbox](screenshots/admin/orders-laptop.png)

_Order list with status filter chips + search, "Needs accept" queue. Look at: accept/reject workflow entry._

**Orders (phone)** — `orders-phone.png`

![Orders (phone)](screenshots/admin/orders-phone.png)

_Phone layout of the inbox._

**Order detail** — `order-detail-laptop.png`

![Order detail](screenshots/admin/order-detail-laptop.png)

_Full client detail (name, masked phone, address), items, bill maths (e.g. 4×₹30 + ₹250 = ₹370), 7-stage timeline, Accept/Reject buttons (reject requires a reason), final-bill entry, partner assign. Look at: everything needed to decide in one screen._

**Order detail (phone)** — `order-detail-phone.png`

![Order detail (phone)](screenshots/admin/order-detail-phone.png)

_Phone layout of the same._

**Invoices** — `invoices-laptop.png`

![Invoices](screenshots/admin/invoices-laptop.png)

_Order bills list (Cash/UPI on delivery; final bill confirmed at pickup counting)._

**Invoices (phone)** — `invoices-phone.png`

![Invoices (phone)](screenshots/admin/invoices-phone.png)

_Phone layout._

**Contacts** — `contacts-laptop.png`

![Contacts](screenshots/admin/contacts-laptop.png)

_Customer list with masked phone numbers + CSV export. Look at: privacy masking._

**Contacts (phone)** — `contacts-phone.png`

![Contacts (phone)](screenshots/admin/contacts-phone.png)

_Phone layout._

**Reports** — `reports-laptop.png`

![Reports](screenshots/admin/reports-laptop.png)

_Service-wise revenue (6 services) + repeat customers from real local data; honest "No data yet" chart when empty. Look at: no fake numbers._

**Reports (phone)** — `reports-phone.png`

![Reports (phone)](screenshots/admin/reports-phone.png)

_Phone layout._

**Manage → Price List** — `manage-prices-laptop.png`

![Manage → Price List](screenshots/admin/manage-prices-laptop.png)

_All 155 items as stitched care-label cards, prices locked (₹30 Wash & Iron). Look at: price editing safeguards, search._

**Price List (phone)** — `manage-prices-phone.png`

![Price List (phone)](screenshots/admin/manage-prices-phone.png)

_Phone layout._

**Manage → Pickup Slots** — `manage-slots-laptop.png`

![Manage → Pickup Slots](screenshots/admin/manage-slots-laptop.png)

_Slot window settings (five 2-hour windows, 10 AM–8 PM)._

**Slots (phone)** — `manage-slots-phone.png`

![Slots (phone)](screenshots/admin/manage-slots-phone.png)

_Phone layout._

**Manage → Promo Codes** — `manage-promos-laptop.png`

![Manage → Promo Codes](screenshots/admin/manage-promos-laptop.png)

_Promo CRUD with date windows enforced (expired promos rejected)._

**Promos (phone)** — `manage-promos-phone.png`

![Promos (phone)](screenshots/admin/manage-promos-phone.png)

_Phone layout._

**Manage → Feature Toggles** — `manage-toggles-laptop.png`

![Manage → Feature Toggles](screenshots/admin/manage-toggles-laptop.png)

_Calculator/Stain Guide/offer toggles. OFF = feature fully absent from customer app. Look at: safe-default behaviour._

**Toggles (phone)** — `manage-toggles-phone.png`

![Toggles (phone)](screenshots/admin/manage-toggles-phone.png)

_Phone layout._

**Manage → Audit Log** — `manage-audit-laptop.png`

![Manage → Audit Log](screenshots/admin/manage-audit-laptop.png)

_Admin action history (who did what, when)._

**Audit Log (phone)** — `manage-audit-phone.png`

![Audit Log (phone)](screenshots/admin/manage-audit-phone.png)

_Phone layout._

**Social & Automation** — `social-laptop.png`

![Social & Automation](screenshots/admin/social-laptop.png)

_Connect-ready cards: Meta (FB/IG), WhatsApp official API, LinkedIn — all honestly "Setup pending / nothing live yet". Look at: no fake-live claims._

**Social (phone)** — `social-phone.png`

![Social (phone)](screenshots/admin/social-phone.png)

_Phone layout._

---

Pack prepared locally 2026-12-06. Secrets scan across the whole pack (credentials,
keystore, env files, tokens, phone-number fragments): **CLEAN** — see the pack
preparation report.

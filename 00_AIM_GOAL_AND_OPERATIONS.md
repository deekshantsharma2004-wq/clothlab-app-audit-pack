# ClothLab — Aim, Goal & Operations

> Read this first. It explains what this project is, what we are trying to achieve, and
> how the business will be operated day to day. Full technical detail is in
> [`docs/PROJECT_DETAILS.md`](docs/PROJECT_DETAILS.md).

## 1. The aim (what and why)

**ClothLab** is a laundry service in **Jaipur, India** — home pickup and delivery of
washing, ironing, dry cleaning, shoe cleaning, bed & bath and household cleaning.
This repository is a **brand-new mobile app** for it: a customer app, an Admin
operations panel, and a Partner (pickup/delivery staff) role, all in one
Expo / React Native / TypeScript codebase.

Why a new app: the previous ClothLab app was built by an outside developer, and its
code and store listing are not under the owner's control. This build is made fresh,
under the owner's own control, matching the old app's real services, prices and logic,
with judged improvements added. It is a **solo-owned** business app — no partners,
no outside developer dependency.

**Goal:** a premium, Play-Store-grade brand app that is **code-complete and
deploy-ready**, so it can go live as soon as the owner connects his own accounts
(backend, SMS, store accounts). Current honest state: code-complete, independently
audited, pilot APK built and delivered for device testing — **not live yet**, because
those external accounts are not connected yet. Nothing in the app pretends to be live
when it is not.

## 2. Who it serves

1. **Customers in Jaipur** (within a 20 km service area) who want laundry picked up
   from home and delivered back in 24–48 hours.
2. **The owner/operator**, who runs daily orders from the Admin panel.
3. **Pickup/delivery partners**, who collect, count and deliver clothes.

## 3. What the app does (the product)

- **Catalogue (locked truth):** 6 services, **155 items** — Wash & Iron (10 items,
  from ₹30/piece), Steam Iron (15, ₹15), Dry Cleaning (107, ₹35), Shoe Cleaning
  (3, ₹300/pair), Bed & Bath (9, ₹85), Household Cleaning (11, ₹50; carpet per sq ft).
  No per-kg pricing, no invented services.
- **Pricing:** per-piece prices; XtraSaver automatic saving on baskets of ₹499+;
  FLAT 50% OFF on a customer's first 3 orders; admin promo codes; offers never stack
  (best saving wins); small-order fee ₹30 under ₹198; **Cash/UPI on delivery only**;
  final bill confirmed at pickup after counting.
- **Booking:** choose items → basket → pickup slot (five 2-hour windows, 10 AM–8 PM,
  book up to 4 days ahead) → review → order placed with an order code.
- **Tracking:** customer sees 5 friendly stages (Pickup Booked → Picked Up → Cleaning
  → Ready → Delivered); Admin works with the full 7 stages.
- **Login:** phone-number OTP (6-digit, hashed, rate-limited). A production build
  without an SMS provider **refuses login by design** — it never shows a test code.
- **Admin:** accept/reject orders (reject needs a reason), final-bill entry, partner
  assignment, invoices, contacts with masked phone numbers, reports, price list,
  slots, promo codes, feature toggles (OFF = feature fully absent from the customer
  app), audit log, and a connect-ready Social & Automation section.
- **Two-way sync (connect-ready):** one sync layer; today it runs on-device with an
  honest "Local only — backend not connected" badge. The Supabase adapter already
  speaks the real server contract and activates when the backend is connected.
  Money fields are server-wins; the client never sends prices — the server always
  recomputes from the catalogue, so a tampered client cannot create a ₹0 order.

## 4. How we operate day to day

1. Customer books a pickup in the app and gets an order code.
2. The owner opens **Admin → Orders**; new orders sit in a "Needs accept" queue.
   Accept, or reject with a written reason.
3. A partner goes for pickup in the chosen slot, **counts the clothes** with the
   customer, and the count is entered in the app.
4. The owner enters the **final bill** based on the actual count (the app's estimate
   is replaced by the counted bill).
5. Clothes go through cleaning; status moves Cleaning → Ready → Out for Delivery.
6. Delivery back to the customer within 24–48 hours; the customer pays **Cash or UPI
   on delivery**. No advance payment, no card data.
7. Prices, slots, promo codes and feature toggles are all managed from Admin —
   no developer needed for daily operations.

Until the backend is connected, this flow runs on a single device (pilot mode):
orders do not yet leave the customer's phone. That changes at the Supabase connect
step below — by design, and labelled honestly in the UI.

## 5. Roadmap — connect steps, in order

Everything below is **connect-ready**: the code is built so the owner does one
account/KYC step per item and the feature starts working. Recommended order
(longest lead time first):

| # | Connect this | What becomes automatic | Blocker to clear |
|---|---|---|---|
| 1 | **DLT registration** (India SMS sender registration) | Legal route for OTP/order SMS | Approval takes days — start first |
| 2 | **Supabase** project (backend + auth) | Orders reach the owner from any device; server price recompute; admin/partner server login | Live RLS leak-test must pass before go-live |
| 3 | **MSG91** SMS account | Real OTP SMS; production login unblocks | Needs DLT done |
| 4 | **Meta Business** (Facebook Page + Instagram) | Scheduled posts from one place; analytics in Admin | — |
| 5 | **WhatsApp Cloud API** (official Meta API only) | Automatic order-status WhatsApp messages after customer opt-in | Business verification + template approval |
| 6 | **LinkedIn** Company Page | Manual posts (honest note: low lead value for a local laundry) | — |
| 7 | **Play Console + Apple Developer** accounts, clothlab.in privacy pages | Store submission (production builds, closed testing where required) | Real-phone user test first |

Also pending before public launch: a real Android-phone user test of the pilot APK,
and owner decisions that were deliberately **not** invented in code — FLAT 50% rupee
cap, 16 items' missing XtraSaver prices, serviceable PIN-code list, final package
name, support WhatsApp publish decision, final legal wording. Each is listed in
`docs/PROJECT_DETAILS.md` §13.

## 6. Success and kill criteria

**Success looks like:** real customers in Jaipur booking pickups through the app,
orders flowing to the owner through the connected backend, repeat orders, and the
app published on Google Play (and the App Store) under the owner's own accounts —
operated daily from the Admin panel without a developer.

**Kill / stop criteria (from the project's own records):**

- No go-live until the connect-time gates pass: Supabase RLS leak-test, SMS/DLT live,
  privacy URLs live, and a real-phone user test with no blocking defects. Shipping
  earlier would be "fake-live" and is treated as a failure, not a shortcut.
- Any audit finding of a live secret leak, a price change without the owner, or a
  fake-live claim stops delivery until fixed (the project's "Andon Cord" rule).
- If the pilot device test shows the core order flow is unusable for a non-tech
  customer, the flow gets fixed before any store submission — store launch is never
  used as the first real test.

## 7. Rules this project never breaks

- Prices are locked; no price change without the owner. Wash & Iron is ₹30.
- No fake-live: anything not connected says "Setup pending" in the UI.
- No fake reviews, ratings, numbers or invented services.
- Real assets only — no AI/stock lookalike product imagery.
- Professional English on all product surfaces.
- No secrets in code or repo; signing keys and credentials never leave the owner's
  machine.

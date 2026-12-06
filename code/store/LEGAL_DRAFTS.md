# Legal Drafts Pointer — INTERNAL (store docs are internal, not a customer surface)

The in-app policy texts live in `src/app/legal.tsx` (Privacy / Terms / Cancellation & Refund), adapted from the ClothLab website policy pages (pages.js, updated 20 Nov 2026).

**Status: DRAFT.** Founder decisions pending since 2026-11-29:
1. Keep or remove the legal promises (re-clean free, damage/loss up to 10× cleaning charge, 48-hour complaint window, 48h-ack / 30-day-resolve grievance timelines).
2. Grievance officer name + address (founder skipped providing these) — template below, **FOUNDER-DECISION**.
3. FLAT 50% offer cap amount.

Until the founder approves final wording, the app marks every policy screen "DRAFT — pending final legal approval" and no legal promise is presented as final.

**Single source for public URLs (C-06):** `app.json` → `expo.extra.privacyPolicyUrl` = `https://clothlab.in/privacy-policy` and `expo.extra.accountDeletionUrl` = `https://clothlab.in/account-deletion`. **Both are NOT LIVE — BLOCKED until clothlab.in live (founder step).** Public URLs must be live before store submission; until then, no doc may claim they work.

**In-app route (M-22, verified after L4):** **Account → Policies (also under Support → Legal)** — `src/app/account.tsx` → `/legal` and `src/app/support.tsx` → `/legal`, both verified in code on 2026-12-06.

## Grievance officer — doc template (H-20, FOUNDER-DECISION)

Fill these placeholders only with founder-approved values. This template is INTERNAL until the founder approves publication; do not copy placeholders into the app or listing.

```
Grievance Officer (INTERNAL TEMPLATE — [FOUNDER TO NAME])
Name: [FOUNDER TO NAME]
Designation: [FOUNDER TO NAME — e.g. Grievance Officer, ClothLab]
Postal address: [FOUNDER TO NAME — full Jaipur address for grievance notices]
Email: clothlabdotin@gmail.com (order code required as reference)
Acknowledgement timeline: [FOUNDER TO CONFIRM — draft says 48 hours; confirm or change]
Resolution timeline: [FOUNDER TO CONFIRM — draft says 30 days; confirm or change]
```

Founder steps to close H-20:
- [ ] Name the grievance officer (person + designation).
- [ ] Provide the postal address for grievance notices.
- [ ] Confirm or change the draft timelines (48h acknowledgement / 30-day resolution).
- [ ] Approve the final grievance wording for `src/app/legal.tsx` and the public privacy page.
- [ ] Re-check that Support screen grievance text matches the approved wording.

## DPDP notice checklist (founder / legal steps — H-20)

India DPDP Act notice and compliance items to close with founder/legal review before public launch. This is a checklist, not legal advice; final wording needs founder/legal approval.

- [ ] **Notice & consent:** privacy notice in clear language listing what personal data is collected (name, phone, address, order details, session token) and why; consent captured at account creation / first order.
- [ ] **Purpose limitation:** data used only for order fulfilment, delivery-partner sharing for that order, and OTP delivery via SMS provider — as declared in `PLAY_DATA_SAFETY.md`.
- [ ] **Retention:** retention periods defined per data type (account, orders as business records, OTP data pruned after expiry, audit log cap) and stated in the final policy; deletion flow honoured (in-app + public URL once live).
- [ ] **Data-principal rights:** access/export (Account → Download my data), correction (in-app profile/address edit), erasure (Account → Delete my account + public deletion route) — verify each works end-to-end on the live backend.
- [ ] **Breach handling:** breach detection, internal escalation, and notification process (to affected users and the Data Protection Board as required) documented; owner named.
- [ ] **Grievance redressal:** officer named (above), complaint channel published, timelines honoured.
- [ ] **Processors:** SMS provider, Supabase, and support inbox provider listed as processors with purpose; no sale of personal data.
- [ ] **Children:** service terms require 18+ to order; no children's data collected knowingly.
- [ ] **Final legal pass:** founder/legal review of Privacy / Terms / Refund final wording; remove DRAFT banners only after approval.

## Age-rating note (M-18)

Draft questionnaire answers (no objectionable content; 18+ account term) are in `LISTING_COPY.md` → "Age rating — questionnaire answers drafted". Keep the store rating answers and the in-app 18+ term consistent; do not claim an in-app age gate that does not exist.

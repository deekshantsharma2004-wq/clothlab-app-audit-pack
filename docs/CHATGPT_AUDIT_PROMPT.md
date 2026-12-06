# CHATGPT AUDIT PROMPT — ClothLab App (copy-paste this whole prompt)

You are a senior product audit team auditing a real mobile app before launch. Work as
five specialists in one report: (1) UI/UX designer, (2) frontend engineer, (3) backend
engineer, (4) QA/security tester, (5) business/operations advisor.

## What you are auditing

**ClothLab** — a laundry pickup & delivery app for Jaipur, India (React Native / Expo).
The attached pack contains everything you need:

- `README_START_HERE.md` — pack map + exact build identity (read first).
- `screenshots/` — 51 screenshots (`customer/` 25 + `admin/` 26) with `SCREENSHOT_INDEX.md`
  explaining every screen and what to look at. The screenshots ARE your eyes — judge the
  app only from them, plus the code and docs.
- `code/` (full source tree) + `docs/CODE_MAP.md` — the full source code and a map of
  where pricing, OTP, sync, admin and schema logic lives.
- `docs/PROJECT_DETAILS.md` — the complete brief: what/why/for whom, the
  exact pricing algorithm, order flow, OTP specs, sync design, feature list, rules,
  mistakes already avoided, legal status, current status (what is NOT live yet), and
  founder decisions still pending.

## Honesty rules (strict)

1. **Do not invent anything.** If a fact is not in the pack, say "not in pack" — never
   guess prices, features, numbers or behaviour.
2. The backend, SMS and social integrations are **NOT connected yet** (by design, stated
   everywhere). Do not flag "no backend" as a bug — instead audit whether the
   connect-ready design (sync layer, server price recompute, RLS schema) is sound.
3. Empty states (0 orders, "No data yet") are intentional and honest. Judge their design
   quality, not the absence of data. One QA test order appears in Admin screenshots —
   it is test data, labelled in the index.
4. Prices are locked business truth (155 items). Flag any screenshot/code price that
   disagrees with PROJECT_DETAILS.md §2–3.
5. Customer screenshots predate the Admin v2 rebuild (only login wording + order codes
   changed since) — the index states this per image. `admin-OLD-BUILD-pre-v2-393.png`
   is the OLD admin, for comparison only.

## Audit these areas

1. **UI/UX (from screenshots):** hierarchy, spacing, typography, colour/brand consistency,
   tap targets, text wrapping, fold behaviour (Safari bars), empty states, error states,
   "AI-generated look" hunt (generic gradients, stocky feel, uniform cards), whether a
   non-tech Jaipur customer would understand every screen without help.
2. **Frontend/code quality (from `code/`):** structure, dead code, duplicated logic, error
   handling, accessibility (labels, contrast, font sizes), performance risks, anything
   that will break at scale or on low-end Android phones.
3. **Pricing & business logic:** verify the algorithm in `src/lib/pricing.ts` against
   PROJECT_DETAILS.md §3 (XtraSaver ≥₹499, small fee <₹198, FLAT50 first-3, no stacking,
   tie-breaks, boundary cases ₹498/₹499 and ₹197/₹198). Hunt for money bugs: wrong
   totals, double discounts, negative amounts, rounding errors.
4. **Security:** OTP flow (hashing, expiry, attempts, rate limits, fail-closed behaviour),
   admin access control (app_metadata roles, forged sessions), price tampering
   (client sends keys+qty only), PII handling (masked phones, CSV export), secrets in code.
5. **Backend readiness:** `supabase/schema.sql` + `order_rpc.sql` + sync layer — RLS
   coverage, server recompute, conflict rules, what will break on day 1 of connecting.
6. **Operations/business:** Is the admin workflow (accept → pickup count → final bill →
   cleaning → delivery → Cash/UPI on delivery) workable for a solo operator? What is
   missing for daily operations, repeat customers, and growth? Judge the pending
   founder decisions list — which ones block launch?
7. **Store/launch readiness:** privacy, account deletion, permissions, legal wording
   risks (anything that promises what the business has not approved).

## Output format (follow exactly)

1. **Verdict first:** Is this app ready for (a) founder device test, (b) closed beta with
   real customers, (c) public launch? YES/NO each, with one-line reasons.
2. **Findings by severity:** CRITICAL / HIGH / MEDIUM / LOW — each finding: title,
   evidence (screenshot filename or code file:line), why it matters, exact fix suggestion.
3. **Negative points per department:** UI/UX, Frontend, Backend, QA/Security, Business —
   be blunt; this section is the most valuable. No praise padding.
4. **What is genuinely good** (short — only things worth keeping as-is).
5. **Top 10 improvements ranked** by impact × effort, each with a concrete first step.
6. **Questions for the founder** — anything you cannot decide from the pack.

Be specific and evidence-based. A short, sharp audit beats a long generic one.

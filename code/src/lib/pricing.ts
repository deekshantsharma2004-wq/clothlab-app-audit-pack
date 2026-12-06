import type { BasketLine } from './types';

// Locked ClothLab pricing rules (website orderutil.js computeItemEstimate parity).
// XtraSaver: automatic at basket >= Rs 499 (regular prices), lines with an
// xtraPrice use it (16 of 238 priced entries have no xtraPrice yet — founder
// decision pending, never invent one).
// Small-order fee: Rs 30 when post-saving amount < Rs 198. No hard minimum.
// FLAT 50% OFF first 3 orders: cap is a CONFIG value (H-18). Default null =
// no cap. FOUNDER DECISION PENDING on the cap value — never invent a number.
// Offer eligibility counts the first 3 NON-CANCELLED orders (locked truth:
// cancelled orders never consume an offer slot) — see computeOfferEligibility.
// Offer / XtraSaver / promo NEVER stack. Largest saving wins; tie-break priority
// XtraSaver > promo > offer (a later candidate must be STRICTLY larger to win).
export const XTRA_THRESHOLD = 499;
export const SMALL_ORDER_THRESHOLD = 198;
export const SMALL_ORDER_FEE = 30;
export const FIRST_ORDERS_OFFER_PERCENT = 50;
export const FIRST_ORDERS_OFFER_COUNT = 3;

export const pricingConfig: { flat50CapRupees: number | null } = {
  // FOUNDER DECISION PENDING (H-18): set a rupee ceiling for the FLAT 50%
  // saving, or leave null for no cap. Do not invent a value.
  flat50CapRupees: null,
};

export type Promo = { code: string; pct: number };

export function lineTotal(line: BasketLine, useXtra: boolean): number {
  const unitPrice = useXtra && line.xtraPrice != null ? line.xtraPrice : line.price;
  return unitPrice * line.qty;
}

export type BasketTotals = {
  regularTotal: number;
  xtraTotal: number;
  xtraApplied: boolean;
  xtraSaving: number;
  offerTotal: number;
  offerSaving: number;
  promoSaving: number;
  promo: Promo | null;
  winner: 'xtraSaver' | 'promo' | 'offer' | null;
  appliedSavingLabel: string;
  subtotalAfterSaving: number;
  smallOrderFee: number;
  estimatedTotal: number;
  itemCount: number;
};

export function validPromo(promo?: Promo | null): Promo | null {
  if (!promo || !promo.code) return null;
  const pct = Math.trunc(promo.pct);
  if (!Number.isInteger(pct) || pct < 1 || pct > 90) return null;
  return { code: String(promo.code).toUpperCase(), pct };
}

export type StoredPromo = { code: string; pct: number; active: boolean; validFrom?: string; validTo?: string };

// Promo validity dates are YYYY-MM-DD (IST calendar days, matching
// slots.ts istDateISO). Kept local to this module so the Node check
// harness can load pricing.ts standalone.
const PROMO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const istPromoDateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });

export function promoTodayISO(now: Date = new Date()): string {
  return istPromoDateFmt.format(now); // YYYY-MM-DD in IST
}

/** True when the promo's validity window includes todayISO (inclusive). */
export function isPromoInWindow(p: StoredPromo, todayISO: string): boolean {
  const from = typeof p.validFrom === 'string' ? p.validFrom.trim() : '';
  const to = typeof p.validTo === 'string' ? p.validTo.trim() : '';
  if (from && !PROMO_DATE_RE.test(from)) return false;
  if (to && !PROMO_DATE_RE.test(to)) return false;
  if (from && todayISO < from) return false;
  if (to && todayISO > to) return false;
  return true;
}

// Booking-time promo re-validation (H-10): the client's promo state is NEVER
// trusted. The code is re-resolved against the stored promo list — the promo
// must exist, be active, and have pct in 1–90. The stored pct wins; any
// client-supplied pct is ignored, so tampered state cannot inflate a discount.
// Duplicate handling: if MORE THAN ONE active stored promo shares the code,
// the code is ambiguous and is REJECTED (no first-match guessing). Admin-side
// dedupe is a separate lane; this resolver stays safe even if duplicates exist.
// Validity window (MED-1 fix, DA 2026-12-06): a promo applies ONLY inside
// its validFrom/validTo window (inclusive, IST days). Expired or
// not-yet-started promos resolve to an error — never a discount. Promos
// without dates are always in-window (unchanged behaviour).
export function resolvePromoFromList(code: string, stored: StoredPromo[], todayISO: string = promoTodayISO()): { promo: Promo } | { error: string } {
  const wanted = String(code || '').trim().toUpperCase();
  if (!wanted) return { error: 'Enter a promo code first.' };
  const active = stored.filter((p) => String(p.code || '').trim().toUpperCase() === wanted && p.active);
  if (active.length === 0) return { error: 'This promo code is not valid.' };
  const matches = active.filter((p) => isPromoInWindow(p, todayISO));
  if (matches.length === 0) return { error: 'This promo code is not valid right now.' };
  if (matches.length > 1) return { error: 'This promo code is not valid right now. Please remove it and try again.' };
  const promo = validPromo({ code: matches[0].code, pct: matches[0].pct });
  if (!promo) return { error: 'This promo code is not valid.' };
  return { promo };
}

export function calcBasket(lines: BasketLine[], opts?: { isFirstThreeOrders?: boolean; promo?: Promo | null }): BasketTotals {
  const regularTotal = lines.reduce((sum, l) => sum + lineTotal(l, false), 0);
  const xtraTotal = lines.reduce((sum, l) => sum + lineTotal(l, true), 0);
  const xtraApplied = regularTotal >= XTRA_THRESHOLD;
  const xtraSaving = xtraApplied ? Math.max(0, regularTotal - xtraTotal) : 0;
  const uncappedOfferSaving = opts?.isFirstThreeOrders ? Math.round((regularTotal * FIRST_ORDERS_OFFER_PERCENT) / 100) : 0;
  const offerSaving = pricingConfig.flat50CapRupees != null ? Math.min(uncappedOfferSaving, pricingConfig.flat50CapRupees) : uncappedOfferSaving;
  const promo = validPromo(opts?.promo);
  const promoSaving = promo ? Math.round((regularTotal * promo.pct) / 100) : 0;

  let winner: BasketTotals['winner'] = null;
  let saving = 0;
  const candidates: [BasketTotals['winner'], number][] = [
    ['xtraSaver', xtraSaving],
    ['promo', promoSaving],
    ['offer', offerSaving],
  ];
  for (const [kind, amt] of candidates) {
    if (amt > saving) { saving = amt; winner = kind; }
  }

  const subtotalAfterSaving = regularTotal - saving;
  const appliedSavingLabel =
    winner === 'xtraSaver' ? 'XtraSaver applied'
    : winner === 'promo' ? `Promo ${promo?.code} applied`
    : winner === 'offer' ? 'FLAT 50% OFF (first 3 orders) applied'
    : 'No saving applied';

  const smallOrderFee = lines.length > 0 && subtotalAfterSaving < SMALL_ORDER_THRESHOLD ? SMALL_ORDER_FEE : 0;
  return {
    regularTotal,
    xtraTotal,
    xtraApplied,
    xtraSaving,
    offerTotal: regularTotal - offerSaving,
    offerSaving,
    promoSaving,
    promo,
    winner,
    appliedSavingLabel,
    subtotalAfterSaving,
    smallOrderFee,
    estimatedTotal: subtotalAfterSaving + smallOrderFee,
    itemCount: lines.reduce((n, l) => n + l.qty, 0),
  };
}

export function formatINR(n: number): string {
  return '₹' + n.toLocaleString('en-IN');
}

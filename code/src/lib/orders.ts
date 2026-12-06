import type { BasketLine, Service } from './types';
import { calcBasket, type Promo } from './pricing';
import { offerGateOpen } from './config';

// Order lifecycle (website STATUS_WORDING + founder process 2026-11-20):
// new -> confirmed (pickup scheduled, admin accepted) -> picked-up (counted,
// final bill) -> processing (cleaning) -> ready -> out-for-delivery -> delivered.
// cancelled is terminal. Admin can reject a 'new' order (-> cancelled with reason).
export type OrderStatus = 'new' | 'confirmed' | 'picked-up' | 'processing' | 'ready' | 'out-for-delivery' | 'delivered' | 'cancelled';

export const STATUS_FLOW: OrderStatus[] = ['new', 'confirmed', 'picked-up', 'processing', 'ready', 'out-for-delivery', 'delivered'];

export const STATUS_WORDING: Record<OrderStatus, string> = {
  new: 'Order placed — we have your booking',
  confirmed: 'Pickup scheduled',
  'picked-up': 'Picked up & counted — final bill confirmed',
  processing: 'Cleaning in progress',
  ready: 'Ready — packed and quality-checked',
  'out-for-delivery': 'Out for delivery — your clothes are on the way back to you',
  delivered: 'Delivered — thank you!',
  cancelled: 'Order cancelled — book a new pickup any time.',
};

export type OrderLineSnapshot = BasketLine & { basePrice: number; appliedPrice: number; lineTotal: number };

export type Order = {
  id: string;
  code: string;
  idempotencyKey: string;
  customerPhone: string;
  customerName: string;
  address: string;
  pin: string;
  lines: OrderLineSnapshot[];
  regularTotal: number;
  savingLabel: string;
  smallOrderFee: number;
  estimatedTotal: number;
  finalTotal: number | null;
  finalBillApproved: boolean | null;
  promoCode: string | null;
  offerFirst3: boolean;
  offerExcluded: boolean;
  pickupDate: string;
  pickupSlot: string;
  status: OrderStatus;
  history: { status: OrderStatus; at: string; note?: string }[];
  partnerId: string | null;
  paymentMethod: 'cash-on-delivery' | 'upi-on-delivery';
  createdAt: string;
  deleted?: boolean;
};

export function makeOrderCode(seq: number): string {
  return 'CL' + String(seq).padStart(6, '0');
}

// Quantity rules (M-03): a basket line quantity is always a whole number
// 1–99. UI steppers clamp through this so a negative or runaway quantity can
// never reach a total. Removing a line is a separate action (qty 0 in the UI
// removes the line — it is never stored as a line quantity).
export const MAX_QTY = 99;
export function clampQty(qty: number): number {
  const q = Math.trunc(Number(qty));
  if (!Number.isFinite(q) || q < 1) return 1;
  return Math.min(q, MAX_QTY);
}

// PIN format (H-02): exactly 6 digits, always enforced at booking. Service-area
// membership is separate: when the founder PIN list (config.serviceablePins)
// is non-empty it is enforced; while the list is empty (founder decision
// pending) booking is allowed on format alone so pilot testing is not blocked.
// FOUNDER DECISION PENDING: the exact serviceable PIN list.
export function isValidPinFormat(pin: string): boolean {
  return /^\d{6}$/.test(String(pin ?? '').trim());
}

// Idempotency key (L-03): stable per basket + slot + customer, NOT per screen
// mount. Re-entering the review screen with the same basket and slot produces
// the same key, so a duplicate attempt returns the existing order instead of
// creating a second one (and the booking path checks for an existing order
// BEFORE consuming a sequence number). Changing any line, quantity, date or
// slot produces a different key — a genuinely different booking.
export function makeIdempotencyKey(customerPhone: string, raw: { key: string; qty: number }[], pickupDate: string, pickupSlot: string): string {
  const itemsPart = [...raw]
    .map((r) => ({ key: r.key, qty: Math.trunc(r.qty) }))
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((r) => `${r.key}x${r.qty}`)
    .join(',');
  const seed = `${customerPhone}|${pickupDate}|${pickupSlot}|${itemsPart}`;
  // FNV-1a 32-bit — deterministic, dependency-free.
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `idem_${h.toString(36)}_${seed.length.toString(36)}`;
}

// Basket key MUST include group: Dry Cleaning reuses item names across
// groups (e.g. T-shirt in Women/Men/Kids at different prices). A key without
// group collapses 238 priced entries to 191 and bills the wrong price
// (Guardian HIGH-1, 2026-12-06). Single source of truth for UI + resolver.
export function basketKeyFor(serviceSlug: string, group: string | null | undefined, itemName: string, variantName: string | null | undefined): string {
  return `${serviceSlug}|${group ?? ''}|${itemName}|${variantName ?? ''}`;
}

// Server-side estimate: NEVER trust client prices. Resolve every basket key
// against the catalogue and recompute (website resolveBasket parity).
// Duplicate keys in raw input are merged (quantities summed) before the 1–99
// check (L-04) — the same item can never appear as two lines.
// Per-item unit override wins over the service unit (H-04: Carpet = per sq ft).
export function resolveBasketLines(services: Service[], raw: { key: string; qty: number }[]): { lines?: BasketLine[]; error?: string } {
  const byKey = new Map<string, BasketLine>();
  for (const sv of services) {
    for (const item of sv.items) {
      const unit = item.unit ?? sv.unit;
      if (!item.variants.length) {
        const key = basketKeyFor(sv.slug, item.group, item.name, null);
        byKey.set(key, { key, serviceSlug: sv.slug, serviceName: sv.name, itemName: item.name, groupName: item.group ?? null, variantName: null, unit, price: item.price, xtraPrice: item.xtraPrice ?? null, qty: 0 });
      } else {
        for (const v of item.variants) {
          const key = basketKeyFor(sv.slug, item.group, item.name, v.name);
          byKey.set(key, { key, serviceSlug: sv.slug, serviceName: sv.name, itemName: item.name, groupName: item.group ?? null, variantName: v.name, unit, price: v.price, xtraPrice: v.xtraPrice ?? null, qty: 0 });
        }
      }
    }
  }
  const merged = new Map<string, number>();
  for (const r of raw) {
    const qty = Math.trunc(r.qty);
    if (!Number.isInteger(qty) || qty < 1) return { error: 'Quantity must be a whole number between 1 and 99.' };
    merged.set(r.key, (merged.get(r.key) ?? 0) + qty);
  }
  const lines: BasketLine[] = [];
  for (const [key, qty] of merged) {
    const found = byKey.get(key);
    if (!found) return { error: 'An item in your basket is no longer available — please choose again.' };
    if (qty > MAX_QTY) return { error: 'Quantity must be a whole number between 1 and 99.' };
    lines.push({ ...found, qty });
  }
  return { lines };
}

// Positional offer rule (website abuse.js parity): per customer, the first 3
// NON-CANCELLED, non-offerExcluded orders in time order are offer orders.
// Cancelled orders never consume a slot. Orders placed while the offer gate
// was closed are offerExcluded forever.
export function computeOfferEligibility(priorOrders: Order[], todayIso: string): { eligible: boolean; excluded: boolean } {
  if (!offerGateOpen(todayIso)) return { eligible: false, excluded: true };
  const live = priorOrders.filter((o) => !o.deleted && o.status !== 'cancelled' && !o.offerExcluded).length;
  return { eligible: live < 3, excluded: false };
}

// M-02: restampOfferFlags was removed. It re-marked the first 3 live orders as
// offerFirst3 regardless of which saving actually won, which made the flag lie.
// Honest model: eligibility is always computed live from order history at
// booking (computeOfferEligibility above), and each order's offerFirst3 flag
// records only whether FLAT 50% was the saving actually applied to THAT order
// (set at booking from the totals winner). Past orders are never retroactively
// re-priced; cancelling an early order frees the slot for the NEXT booking
// because eligibility is recomputed from current history every time.

export function canCustomerCancel(order: Order): boolean {
  // Free cancel before pickup; once collected/cleaning, cannot cancel (refund policy).
  return order.status === 'new' || order.status === 'confirmed';
}

export function estimateForOrder(lines: BasketLine[], eligible: boolean, promo?: Promo | null) {
  return calcBasket(lines, { isFirstThreeOrders: eligible, promo });
}

// Client → server order contract (C-03 fix).
//
// The client NEVER sends prices, totals, savings, or order status. It sends
// only: item keys + quantities, pickup slot, address, PIN, promo CODE, a
// payment-method choice, and an idempotency key. Whoever creates the order
// (today: the local store path in review.tsx; at backend connect: the server
// RPC below) resolves every price from the catalogue, recomputes all totals,
// re-validates the promo, and forces status = 'new'. A tampered client
// therefore cannot create a ₹0 order or a self-delivered order.
//
// SERVER RPC (Lane L3 implements the SQL side to this exact contract):
//   Name: create_order
//   Payload (JSON object, snake_case keys):
//   {
//     "idempotency_key": string,          // stable per basket+slot+customer (makeIdempotencyKey)
//     "items": [ { "key": string, "qty": number } ],  // key = basketKeyFor(service|group|item|variant); qty whole 1–99
//     "pickup_date": "YYYY-MM-DD",        // IST calendar date, today .. today+4
//     "pickup_slot": string,              // one of TIME_SLOTS (slots.ts)
//     "address": string,                  // free-text pickup address
//     "pin": string,                      // exactly 6 digits; server also checks serviceable list when set
//     "customer_name": string,            // display name for the order (server may prefer profile name)
//     "promo_code": string | null,        // CODE ONLY — server re-resolves pct from promos table
//     "payment_method": "cash-on-delivery" | "upi-on-delivery"  // customer choice, server allowlist-validates
//   }
//   Server responsibilities (must all happen server-side, never trusted from client):
//     - authenticate the customer; customer identity comes from the session, not the payload
//     - resolve each item key against the catalogue; reject unknown keys
//     - recompute regular total, best single saving (XtraSaver / promo / FLAT50, no stacking),
//       small-order fee and estimated total with the same rules as pricing.ts
//     - compute FLAT50 eligibility from order history (first 3 NON-CANCELLED orders)
//     - re-validate promo: exists + active + pct 1–90; duplicate active codes are ambiguous → reject
//     - validate PIN format (6 digits) + serviceable list when configured
//     - validate slot: real window, ≥60-min lead for today, max 4 days ahead (IST)
//     - force status = 'new'; final_total stays null until counted at pickup
//     - idempotency: unique constraint on idempotency_key; a repeat call returns the existing order
//   Response: the created order (server-computed totals + order code), or an error message.
import { isValidPinFormat, MAX_QTY } from './orders';
import { TIME_SLOTS } from './slots';

export const CREATE_ORDER_RPC = 'create_order';

export type PaymentMethod = 'cash-on-delivery' | 'upi-on-delivery';

export type CreateOrderPayload = {
  idempotency_key: string;
  items: { key: string; qty: number }[];
  pickup_date: string;
  pickup_slot: string;
  address: string;
  pin: string;
  customer_name: string;
  promo_code: string | null;
  payment_method: PaymentMethod;
};

export type CreateOrderInput = {
  idempotencyKey: string;
  items: { key: string; qty: number }[];
  pickupDate: string;
  pickupSlot: string;
  address: string;
  pin: string;
  customerName: string;
  promoCode?: string | null;
  paymentMethod: PaymentMethod;
};

// Builds and validates the contract payload. Returns { payload } or { error }.
// Validation here is a client-side courtesy — the server repeats every check.
export function buildCreateOrderPayload(input: CreateOrderInput): { payload: CreateOrderPayload } | { error: string } {
  if (!input.idempotencyKey) return { error: 'Something went wrong — please try booking again.' };
  if (!input.items || input.items.length === 0) return { error: 'Your basket is empty — add items before booking.' };
  for (const it of input.items) {
    if (!it.key) return { error: 'An item in your basket is no longer available — please choose again.' };
    const qty = Math.trunc(it.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { error: 'Quantity must be a whole number between 1 and 99.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.pickupDate || '')) return { error: 'Choose a pickup slot first.' };
  if (!TIME_SLOTS.includes(input.pickupSlot)) return { error: 'Choose a pickup slot first.' };
  if (!String(input.address || '').trim()) return { error: 'Enter your pickup address.' };
  if (!isValidPinFormat(input.pin)) return { error: 'Enter a valid 6-digit PIN code.' };
  if (input.paymentMethod !== 'cash-on-delivery' && input.paymentMethod !== 'upi-on-delivery') {
    return { error: 'Choose how you will pay on delivery — cash or UPI.' };
  }
  const promo = input.promoCode ? String(input.promoCode).trim().toUpperCase() : null;
  return {
    payload: {
      idempotency_key: input.idempotencyKey,
      items: input.items.map((it) => ({ key: it.key, qty: Math.trunc(it.qty) })),
      pickup_date: input.pickupDate,
      pickup_slot: input.pickupSlot,
      address: String(input.address).trim(),
      pin: String(input.pin).trim(),
      customer_name: String(input.customerName || '').trim(),
      promo_code: promo || null,
      payment_method: input.paymentMethod,
    },
  };
}

// Two-way sync layer — CONNECT-READY (Lane B 2026-12-06).
//
// HONEST STATE TODAY: the backend is NOT connected (Supabase + SMS are
// founder connect steps). The local store (src/lib/store.ts) is the single
// source of truth, so an admin status change and the customer timeline /
// my-orders views can never diverge — they read the same records. Sync
// status therefore reports "Local only — backend not connected" and
// nothing pretends to sync. No fake-live, ever.
//
// WHAT CONNECTS LATER (founder does one step: Supabase project + env vars,
// see admin-design-round-2026-12-06/CONNECT_READY_PLAN.md):
//   * SupabaseAdapter below already speaks to the real server contract:
//     create_order / transition_order_status RPCs (supabase/order_rpc.sql)
//     and PostgREST reads. It stays inert until backendConfig.isConfigured
//     AND a server session token is supplied via setSyncAuthToken().
//   * Order writes keep flowing through store.ts guards locally; the
//     adapter pushes transitions and pulls server orders.
//
// CONFLICT RULE (documented, unit-tested in scripts/check-sync-lane-b.mjs):
//   * Money/price fields: SERVER WINS always (regularTotal, smallOrderFee,
//     estimatedTotal, finalTotal, promoCode, offerFirst3, offerExcluded,
//     lines) — the server recomputes from the catalogue (orderContract.ts),
//     a client copy can never outrank it.
//   * Everything else (status, history, partnerId, paymentMethod, slot):
//     LAST-WRITE-WINS per order, recency = latest history timestamp
//     (orderUpdatedAt below); ties go to the server copy.
//   * The server RPCs remain the final authority: an illegal transition is
//     rejected server-side even if a stale client allowed it locally.
//
// LANE A (admin UI) API — see the order action functions at the bottom:
// acceptOrder / rejectOrder / cancelOrder / advanceOrder / transitionOrder
// plus canTransition / nextStatus / allowedNextStatuses for button states,
// and getSyncStatus() for the honest sync badge. All actions validate via
// store.transitionOrderStatus (ALLOWED_TRANSITIONS + money locks +
// version check) — the UI never writes order objects directly.

import { STATUS_FLOW, STATUS_WORDING, canCustomerCancel, type Order, type OrderStatus } from './orders';
import { ALLOWED_TRANSITIONS, OrderGuardError, store, subscribeStoreChanges, type StoredOrder } from './store';
import { backendConfig } from './supabase';

export type SyncMode = 'local' | 'supabase';

export type SyncStatus = {
  mode: SyncMode;
  /** True only when Supabase env vars are present (founder connected). */
  isConfigured: boolean;
  /** Customer/admin-safe one-line label for UI badges. */
  label: string;
  /** Orders changed locally that a configured adapter still has to push. Always 0 in local mode (nothing is queued — local IS the truth). */
  pendingCount: number;
  lastSyncAt: string | null;
  lastError: string | null;
};

export type SyncResult =
  | { ok: true; pushed: number; pulled: number }
  | { ok: false; skipped: true; reason: 'local-mode' | 'not-configured' | 'needs-auth' }
  | { ok: false; skipped: false; error: string };

export interface SyncAdapter {
  readonly mode: SyncMode;
  isConfigured(): boolean;
  /** Push one order's current local state to the backend. Local adapter: no-op success. */
  pushOrder(order: StoredOrder): Promise<SyncResult>;
  /** Pull server orders and merge with the conflict rule. Local adapter: no-op success. */
  pullOrders(): Promise<SyncResult>;
  syncNow(): Promise<SyncResult>;
}

// --- Conflict rule (pure, tested) ------------------------------------------

const SERVER_WINS_FIELDS = [
  'regularTotal', 'smallOrderFee', 'estimatedTotal', 'finalTotal',
  'promoCode', 'offerFirst3', 'offerExcluded', 'lines',
] as const;

/** Recency of an order = its latest history timestamp (createdAt fallback). */
export function orderUpdatedAt(order: Order): string {
  let latest = order.createdAt;
  for (const h of order.history) if (h.at > latest) latest = h.at;
  return latest;
}

/**
 * Merge a local and a server copy of the same order.
 * Money fields always come from the server; the rest is last-write-wins
 * by orderUpdatedAt, ties to the server.
 */
export function resolveOrderConflict(local: StoredOrder, server: StoredOrder): StoredOrder {
  const winner = orderUpdatedAt(server) >= orderUpdatedAt(local) ? server : local;
  const merged: StoredOrder = { ...winner };
  for (const f of SERVER_WINS_FIELDS) {
    (merged as Record<string, unknown>)[f] = server[f];
  }
  return merged;
}

// --- Adapters ---------------------------------------------------------------

class LocalAdapter implements SyncAdapter {
  readonly mode: SyncMode = 'local';
  isConfigured(): boolean { return false; }
  async pushOrder(): Promise<SyncResult> { return { ok: false, skipped: true, reason: 'local-mode' }; }
  async pullOrders(): Promise<SyncResult> { return { ok: false, skipped: true, reason: 'local-mode' }; }
  async syncNow(): Promise<SyncResult> { return { ok: false, skipped: true, reason: 'local-mode' }; }
}

// Connect-ready Supabase adapter. Wired to the existing env config in
// supabase.ts (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY).
// Inert until configured AND a server session token is set — every method
// then reports an honest skipped result instead of pretending to sync.
// NOT live-tested: no backend exists yet (leak test is the launch gate).
class SupabaseAdapter implements SyncAdapter {
  readonly mode: SyncMode = 'supabase';
  private authToken: string | null = null;

  isConfigured(): boolean { return backendConfig.isConfigured; }
  setAuthToken(token: string | null): void { this.authToken = token; }

  private headers(): Record<string, string> | null {
    if (!backendConfig.isConfigured || !this.authToken) return null;
    return {
      apikey: backendConfig.supabaseAnonKey,
      Authorization: `Bearer ${this.authToken}`,
      'Content-Type': 'application/json',
    };
  }

  private notReady(): SyncResult {
    return { ok: false, skipped: true, reason: backendConfig.isConfigured ? 'needs-auth' : 'not-configured' };
  }

  // Push = ask the server to apply the order's CURRENT status through the
  // transition_order_status RPC (the single server mutation path, H-14).
  // The server re-validates the transition, version and money window; the
  // client never sends prices (orderContract.ts).
  async pushOrder(order: StoredOrder): Promise<SyncResult> {
    const headers = this.headers();
    if (!headers) return this.notReady();
    try {
      const res = await fetch(`${backendConfig.supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/transition_order_status`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          p_order_id: order.id,
          p_to_status: order.status,
          p_expected_version: order.version ?? 1,
          p_note: order.history[order.history.length - 1]?.note ?? null,
          p_final_total: order.finalTotal,
          p_payment_method: order.paymentMethod,
          p_counted: order.countedPieces ?? null,
        }),
      });
      if (!res.ok) return { ok: false, skipped: false, error: `Server rejected sync for ${order.code} (${res.status}).` };
      return { ok: true, pushed: 1, pulled: 0 };
    } catch (e) {
      return { ok: false, skipped: false, error: e instanceof Error ? e.message : 'Sync failed.' };
    }
  }

  // Pull = read the caller's orders through PostgREST (RLS scopes rows to
  // the signed-in user server-side) and merge each with the conflict rule.
  async pullOrders(): Promise<SyncResult> {
    const headers = this.headers();
    if (!headers) return this.notReady();
    try {
      const res = await fetch(`${backendConfig.supabaseUrl.replace(/\/$/, '')}/rest/v1/orders?select=*`, { headers });
      if (!res.ok) return { ok: false, skipped: false, error: `Server read failed (${res.status}).` };
      const serverOrders = (await res.json()) as StoredOrder[];
      const localOrders = await store.getAllOrders('admin');
      const localById = new Map(localOrders.map((o) => [o.id, o as StoredOrder]));
      let pulled = 0;
      for (const serverOrder of serverOrders) {
        const local = localById.get(serverOrder.id);
        if (!local) continue; // new-server-order import lands with the connect round (identity bridge H-15)
        const merged = resolveOrderConflict(local, serverOrder);
        if (JSON.stringify(merged) !== JSON.stringify(local)) {
          await store.updateOrder(merged);
          pulled += 1;
        }
      }
      return { ok: true, pushed: 0, pulled };
    } catch (e) {
      return { ok: false, skipped: false, error: e instanceof Error ? e.message : 'Sync failed.' };
    }
  }

  async syncNow(): Promise<SyncResult> {
    if (!this.headers()) return this.notReady();
    const pull = await this.pullOrders();
    if (!pull.ok) return pull;
    return { ok: true, pushed: 0, pulled: pull.pulled };
  }
}

// --- Sync state -------------------------------------------------------------

const localAdapter = new LocalAdapter();
const supabaseAdapter = new SupabaseAdapter();
const pendingOrderIds = new Set<string>();
let lastSyncAt: string | null = null;
let lastError: string | null = null;
let initialised = false;

/** The adapter in force: Supabase only when the founder has connected env config. */
export function getSyncAdapter(): SyncAdapter {
  return backendConfig.isConfigured ? supabaseAdapter : localAdapter;
}

/** Hand the adapter the signed-in server session token (connect round). */
export function setSyncAuthToken(token: string | null): void {
  supabaseAdapter.setAuthToken(token);
}

/**
 * Start observing store writes. In local mode this only proves the hook
 * path — nothing is queued, because the local store IS the truth and
 * there is nowhere to sync to. With Supabase configured, changed orders
 * are marked pending until syncNow() pushes them.
 */
export function initSync(): void {
  if (initialised) return;
  initialised = true;
  subscribeStoreChanges((event) => {
    if (!backendConfig.isConfigured) return;
    if (event.type === 'order-saved' || event.type === 'order-updated') {
      pendingOrderIds.add(event.orderId);
    }
  });
}

export function getSyncStatus(): SyncStatus {
  const configured = backendConfig.isConfigured;
  return {
    mode: configured ? 'supabase' : 'local',
    isConfigured: configured,
    label: configured
      ? (lastSyncAt ? `Backend connected — last synced ${lastSyncAt}` : 'Backend connected — sync ready')
      : 'Local only — backend not connected',
    pendingCount: configured ? pendingOrderIds.size : 0,
    lastSyncAt,
    lastError,
  };
}

/** Run a sync cycle. Local mode: honest no-op (skipped), never fake success. */
export async function syncNow(): Promise<SyncResult> {
  const adapter = getSyncAdapter();
  if (adapter.mode === 'local') return { ok: false, skipped: true, reason: 'local-mode' };
  let pushed = 0;
  const all = (await store.getAllOrders('admin')) as StoredOrder[];
  const byId = new Map(all.map((o) => [o.id, o]));
  for (const id of [...pendingOrderIds]) {
    const order = byId.get(id);
    if (!order) { pendingOrderIds.delete(id); continue; }
    const r = await adapter.pushOrder(order);
    if (r.ok) { pendingOrderIds.delete(id); pushed += 1; }
    else if (!r.skipped) { lastError = r.error; return r; }
    else return r;
  }
  const pull = await adapter.pullOrders();
  if (!pull.ok) { if (!pull.skipped) lastError = pull.error; return pull; }
  lastSyncAt = new Date().toISOString();
  lastError = null;
  return { ok: true, pushed, pulled: pull.pulled };
}

// --- Order actions for Lane A (admin UI) ------------------------------------
// Every action goes through store.transitionOrderStatus, which enforces
// ALLOWED_TRANSITIONS (the 7-stage flow + pre-pickup cancel), the
// final-bill window, delivered money-lock and optimistic version checks.
// Errors are OrderGuardError with customer-safe messages — show them as-is.

export type OrderActionOpts = {
  note?: string;
  expectedVersion?: number;
  finalTotal?: number | null;
  paymentMethod?: Order['paymentMethod'];
  countedPieces?: Record<string, number>;
};

/** Pure: may this order move from -> to? (Same-status = field edit, allowed by the store guard.) */
export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return from === to || ALLOWED_TRANSITIONS[from].includes(to);
}

/** Pure: statuses reachable from `status` (for button enable/disable states). */
export function allowedNextStatuses(status: OrderStatus): OrderStatus[] {
  return [...ALLOWED_TRANSITIONS[status]];
}

/** Pure: the next stage in the 7-stage flow, or null at delivered/cancelled. */
export function nextStatus(status: OrderStatus): OrderStatus | null {
  const i = STATUS_FLOW.indexOf(status);
  if (i < 0 || i >= STATUS_FLOW.length - 1) return null;
  return STATUS_FLOW[i + 1];
}

/** Generic validated transition (admin/partner). Throws OrderGuardError on any illegal move. */
export async function transitionOrder(orderId: string, toStatus: OrderStatus, actor: string, opts?: OrderActionOpts): Promise<Order> {
  return store.transitionOrderStatus(orderId, toStatus, actor, opts);
}

/** Admin accepts a new order -> pickup scheduled. Only valid from 'new'. */
export async function acceptOrder(orderId: string, actor: string, opts?: OrderActionOpts): Promise<Order> {
  const order = await findOrder(orderId);
  if (order.status !== 'new') throw new OrderGuardError(`Only a new order can be accepted (this order is ${order.status}).`);
  return store.transitionOrderStatus(orderId, 'confirmed', actor, opts);
}

/** Admin rejects a new order -> cancelled with the reason kept in history. Only valid from 'new'. */
export async function rejectOrder(orderId: string, actor: string, reason: string, opts?: OrderActionOpts): Promise<Order> {
  const order = await findOrder(orderId);
  if (order.status !== 'new') throw new OrderGuardError(`Only a new order can be rejected (this order is ${order.status}).`);
  const note = String(reason || '').trim();
  if (!note) throw new OrderGuardError('Give a short reason for rejecting this order.');
  return store.transitionOrderStatus(orderId, 'cancelled', actor, { ...opts, note: `Rejected: ${note}` });
}

/** Cancel before pickup (new/confirmed only — canCustomerCancel rule). */
export async function cancelOrder(orderId: string, actor: string, opts?: OrderActionOpts): Promise<Order> {
  const order = await findOrder(orderId);
  if (!canCustomerCancel(order)) throw new OrderGuardError('This order can no longer be cancelled — pickup has already happened.');
  return store.transitionOrderStatus(orderId, 'cancelled', actor, opts);
}

/** Move one stage forward in the 7-stage flow. Throws at delivered/cancelled. */
export async function advanceOrder(orderId: string, actor: string, opts?: OrderActionOpts): Promise<Order> {
  const order = await findOrder(orderId);
  const next = nextStatus(order.status);
  if (!next) throw new OrderGuardError(`This order is already ${order.status} — it cannot move further.`);
  return store.transitionOrderStatus(orderId, next, actor, opts);
}

async function findOrder(orderId: string): Promise<StoredOrder> {
  const all = (await store.getAllOrders('admin')) as StoredOrder[];
  const order = all.find((o) => o.id === orderId);
  if (!order) throw new OrderGuardError('Order not found.');
  return order;
}

// --- Customer view model ------------------------------------------------------
// timeline.tsx and my-orders.tsx already read store.getOrdersForPhone —
// the SAME records the admin actions above write. These helpers give Lane
// A (and the checks) the customer-facing view of that single truth.

export type CustomerOrderView = {
  id: string;
  code: string;
  status: OrderStatus;
  statusWording: string;
  amount: number;
  pickupDate: string;
  pickupSlot: string;
  itemCount: number;
  canCancel: boolean;
};

export function customerOrderView(order: Order): CustomerOrderView {
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    statusWording: STATUS_WORDING[order.status],
    amount: order.finalTotal ?? order.estimatedTotal,
    pickupDate: order.pickupDate,
    pickupSlot: order.pickupSlot,
    itemCount: order.lines.reduce((n, l) => n + l.qty, 0),
    canCancel: canCustomerCancel(order),
  };
}

/** The customer's orders as their screens see them (newest first). */
export async function listCustomerOrders(phone: string): Promise<CustomerOrderView[]> {
  const mine = (await store.getOrdersForPhone(phone)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return mine.map(customerOrderView);
}

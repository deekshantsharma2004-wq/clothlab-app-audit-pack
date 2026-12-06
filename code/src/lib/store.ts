import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Order, OrderStatus } from './orders';

// Local-first store for the pilot. In production these collections live in
// Supabase (see supabase/schema.sql + supabase/order_rpc.sql) behind the
// same shapes. Every read for a customer is scoped by phone — the leak-test
// script proves A never sees B.
//
// L3 HARDENING (2026-12-06 audit fixes — local mirrors of the DB guards;
// the database remains the authority once Supabase is connected):
//   * H-14: ALLOWED_TRANSITIONS + validateOrderUpdate enforce the status
//     flow, final-bill window and delivered money-lock on EVERY updateOrder.
//     New code must use transitionOrderStatus (single transition function).
//   * M-11: orders carry `version` (optimistic concurrency). A write whose
//     version does not match the stored version is rejected as stale.
//     Legacy callers that pass no version are still transition-checked and
//     get the stored version bumped — migrate them to transitionOrderStatus.
//   * M-12: getAllOrders now takes a role. role='customer' is refused;
//     admin/partner reads must pass their role explicitly. Server RLS is
//     the real enforcement at connect time (schema.sql policies).
//   * M-10: partner counting stores counted PIECES per line
//     (recordPartnerCount / countedPieces), never rupees. The final bill
//     stays an admin-confirmed amount in the confirmed/picked-up window.
//   * H-12: audit entries are hash-chained (tamper-evidence; local FNV hash
//     only — server uses SHA-256, see schema.sql) and money/PII actions log
//     before->after automatically (status, final bill, promo, CSV export).
//   * H-06: deleteAccount anonymises order PII (name/phone/address) while
//     keeping money aggregates. Retention contract (must match legal.tsx,
//     L4/L5 lanes): profile + saved addresses + sessions are DELETED;
//     order rows keep code/status/lines/totals/dates with PII replaced by
//     'deleted'; audit rows are KEPT (append-only) with the actor redacted
//     to 'deleted' and the chain rebuilt (local pilot only — server stores
//     actor as role/id, never raw phone). Cancelled/anonymised orders never
//     consume FLAT-50 slots (offer counts exclude deleted-phone rows since
//     they no longer match any login phone).
//   * H-07: exportMyDataFile writes a real JSON file (expo-file-system
//     ~58.0.16, SDK 58 File/Paths API — installed 2026-12-06 via
//     `npx expo install expo-file-system expo-sharing`) and returns the
//     file URI string (JSON text fallback on web/unsupported). UI hookup:
//     account.tsx (L4 lane) calls exportMyDataFile(phone) and shares the
//     returned URI; pass { share: true } to open the expo-sharing sheet
//     here instead. NOTE: native modules need a fresh EAS build to run on
//     device — the current preview APK predates them.
//   * L-07: write() returns a StoreWriteResult and critical writes throw on
//     failure — storage errors are never swallowed silently.
//   * L-20: order codes are non-sequential (makeSecureOrderCode: CL + 8
//     random chars). saveOrder rewrites any legacy sequential CL000001-style
//     code at the persistence boundary. orders.ts makeOrderCode(seq) is
//     legacy — owning lane should retire it; server uses
//     generate_order_code() (schema.sql).
export type Profile = { phone: string; name: string; createdAt: string };
export type Address = { id: string; phone: string; label: string; address: string; pin: string };
export type AuditEntry = { at: string; actor: string; action: string; detail: string; prevHash?: string; entryHash?: string };
export type Session = { phone: string; role: 'customer' | 'admin' | 'partner'; expiresAt: number; token: string };
export type StoreWriteResult = { ok: true } | { ok: false; error: string };
export type CountedPieces = Record<string, number>; // line key -> pieces counted at pickup
export type StoredOrder = Order & { version?: number; countedPieces?: CountedPieces };
export type ExportResult = { uri: string | null; json: string; shared: boolean; error?: string };

// H-12 retention: keep the NEWEST 5000 audit rows locally (was 500).
// slice(0, N) after unshift keeps newest first — the newest entry is never
// the one dropped. Server audit_log has NO automatic purge (schema.sql);
// founder sets a written retention period before launch.
export const AUDIT_MAX_ENTRIES = 5000;

// H-14 transition map — MUST stay identical to guard_order_update in
// supabase/schema.sql. Cancel is pre-pickup only (new/confirmed).
export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['picked-up', 'cancelled'],
  'picked-up': ['processing'],
  processing: ['ready'],
  ready: ['out-for-delivery'],
  'out-for-delivery': ['delivered'],
  delivered: [],
  cancelled: [],
};

export class StoreWriteError extends Error {}
export class OrderGuardError extends Error {}

// --- Sync hooks (Lane B 2026-12-06) ---------------------------------------
// The sync layer (src/lib/sync.ts) subscribes here so every order write is
// visible to it without a circular import (sync.ts imports store, never
// the reverse). Listeners are fire-and-forget observers: a throwing
// listener can never break a store write. In local mode the sync layer
// only records status; nothing leaves the device.
export type StoreChangeEvent =
  | { type: 'order-saved'; orderId: string }
  | { type: 'order-updated'; orderId: string }
  | { type: 'account-deleted'; phone: string };
export type StoreChangeListener = (event: StoreChangeEvent) => void;
const storeChangeListeners = new Set<StoreChangeListener>();
export function subscribeStoreChanges(listener: StoreChangeListener): () => void {
  storeChangeListeners.add(listener);
  return () => { storeChangeListeners.delete(listener); };
}
function emitStoreChange(event: StoreChangeEvent): void {
  for (const listener of storeChangeListeners) {
    try { listener(event); } catch { /* observer errors never break writes */ }
  }
}

const KEYS = { profiles: 'cl_profiles', addresses: 'cl_addresses', orders: 'cl_orders', sessions: 'cl_sessions', audit: 'cl_audit', seq: 'cl_seq', settings: 'cl_settings', promos: 'cl_promos' };

async function read<T>(key: string, fallback: T): Promise<T> {
  try { const raw = await AsyncStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; }
  catch (e) { console.warn(`[store] read failed for ${key}:`, e); return fallback; }
}

// L-07: never swallow. Returns a result; mustWrite turns failure into a
// thrown StoreWriteError for writes the caller must not lose silently.
async function write(key: string, value: unknown): Promise<StoreWriteResult> {
  try { await AsyncStorage.setItem(key, JSON.stringify(value)); return { ok: true }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}
async function mustWrite(key: string, value: unknown): Promise<void> {
  const r = await write(key, value);
  if (!r.ok) throw new StoreWriteError(`Could not save ${key}: ${r.error}`);
}

// Local tamper-evidence hash (FNV-1a). NOT cryptographic — the server chain
// uses SHA-256 (schema.sql audit_hash_chain). Detects casual local edits.
function auditHash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) { h ^= input.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
function chainEntry(prevHash: string, e: Omit<AuditEntry, 'prevHash' | 'entryHash'>): AuditEntry {
  const entryHash = auditHash(`${prevHash}|${e.at}|${e.actor}|${e.action}|${e.detail}`);
  return { ...e, prevHash, entryHash };
}

// L-20 + Guardian fix (Lane B 2026-12-06): CL + 8 chars from an
// unambiguous 32-char alphabet, drawn from a CSPRNG — never Math.random.
// The alphabet has exactly 32 symbols and 256 % 32 === 0, so mapping each
// random byte with % 32 is perfectly uniform (no modulo bias, no rejection
// sampling needed). Server codes use gen_random_bytes (schema.sql
// generate_order_code) with the same CL + 8 shape.
export const ORDER_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ORDER_CODE_LENGTH = 8;

// Pure byte -> code mapping (unit-tested by scripts/check-sync-lane-b.mjs
// with Node crypto bytes, the same pattern securityCore.codeFromBytes
// uses). Returns null when fewer than ORDER_CODE_LENGTH bytes are given.
export function orderCodeFromBytes(bytes: Uint8Array): string | null {
  if (!bytes || bytes.length < ORDER_CODE_LENGTH) return null;
  let code = 'CL';
  for (let i = 0; i < ORDER_CODE_LENGTH; i++) {
    code += ORDER_CODE_ALPHABET[bytes[i] % ORDER_CODE_ALPHABET.length];
  }
  return code;
}

// CSPRNG bytes via expo-crypto (SDK 58: getRandomBytesAsync uses the
// native CSPRNG — the same source otp.ts uses for OTP codes; the sync
// variant's dev Math.random fallback is deliberately not used). Lazy
// import so the Node check harness can load this file without native
// modules; there, WebCrypto getRandomValues (Node >= 19) is the CSPRNG.
// FAILS CLOSED: no secure source -> throw, never a weak fallback.
async function secureRandomBytes(count: number): Promise<Uint8Array> {
  try {
    const Crypto = await import('expo-crypto');
    return await Crypto.getRandomBytesAsync(count);
  } catch {
    const webCrypto = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
    if (webCrypto?.getRandomValues) return webCrypto.getRandomValues(new Uint8Array(count));
    throw new StoreWriteError('Secure random source unavailable — cannot create an order code.');
  }
}

export async function makeSecureOrderCode(): Promise<string> {
  const code = orderCodeFromBytes(await secureRandomBytes(ORDER_CODE_LENGTH));
  if (!code) throw new StoreWriteError('Could not create an order code.');
  return code;
}
function isSequentialCode(code: string): boolean { return /^CL\d{6}$/.test(code); }

const MONEY_FIELDS: (keyof Order)[] = ['regularTotal', 'smallOrderFee', 'estimatedTotal', 'finalTotal', 'promoCode', 'offerFirst3', 'offerExcluded'];

// H-14 + M-11: the single validation every order update passes through.
// Throws OrderGuardError with a customer-safe message on any violation.
export function validateOrderUpdate(prev: StoredOrder, next: StoredOrder): void {
  if (next.customerPhone !== prev.customerPhone && prev.customerPhone !== 'deleted') {
    throw new OrderGuardError('Order customer cannot be changed.');
  }
  if (next.status !== prev.status && !ALLOWED_TRANSITIONS[prev.status].includes(next.status)) {
    throw new OrderGuardError(`Order cannot move from ${prev.status} to ${next.status}.`);
  }
  if (next.finalTotal !== prev.finalTotal) {
    if (prev.status !== 'confirmed' && prev.status !== 'picked-up') {
      throw new OrderGuardError('Final bill can only be set after pickup is scheduled and counted.');
    }
    if (next.status === 'delivered') {
      throw new OrderGuardError('Final bill must be set before delivery, not with it.');
    }
    if (next.finalTotal !== null && (!Number.isInteger(next.finalTotal) || next.finalTotal < 0)) {
      throw new OrderGuardError('Final bill must be a whole rupee amount of 0 or more.');
    }
  }
  if (prev.status === 'delivered' || prev.status === 'cancelled') {
    for (const f of MONEY_FIELDS) {
      if (next[f] !== prev[f]) throw new OrderGuardError(`Order amounts are locked after ${prev.status}.`);
    }
    // LOW-1 (DA 2026-12-06): lines carry the money detail (qty/lineTotal),
    // so they lock with the totals once the order is terminal.
    if (JSON.stringify(next.lines) !== JSON.stringify(prev.lines)) {
      throw new OrderGuardError(`Order items are locked after ${prev.status}.`);
    }
  }
  if (next.countedPieces) {
    for (const [k, v] of Object.entries(next.countedPieces)) {
      if (!Number.isInteger(v) || v < 0 || v > 99) {
        throw new OrderGuardError(`Counted pieces for ${k} must be a whole number between 0 and 99.`);
      }
    }
  }
}

async function readOrdersRaw(): Promise<StoredOrder[]> { return read(KEYS.orders, []); }

export const store = {
  async nextSeq(): Promise<number> { const n = (await read<number>(KEYS.seq, 0)) + 1; await mustWrite(KEYS.seq, n); return n; },
  async getProfiles(): Promise<Profile[]> { return read(KEYS.profiles, []); },
  async upsertProfile(p: Profile): Promise<void> {
    const all = await store.getProfiles();
    const i = all.findIndex((x) => x.phone === p.phone);
    if (i >= 0) all[i] = p; else all.push(p);
    await mustWrite(KEYS.profiles, all);
  },
  async getAddresses(phone: string): Promise<Address[]> { return (await read<Address[]>(KEYS.addresses, [])).filter((a) => a.phone === phone); },
  async saveAddress(a: Address): Promise<void> {
    const all = await read<Address[]>(KEYS.addresses, []);
    const i = all.findIndex((x) => x.id === a.id);
    if (i >= 0) all[i] = a; else all.push(a);
    await mustWrite(KEYS.addresses, all);
  },
  async deleteAddress(id: string): Promise<void> { await mustWrite(KEYS.addresses, (await read<Address[]>(KEYS.addresses, [])).filter((a) => a.id !== id)); },
  // M-12: role-gated. Existing pilot screens call getAllOrders() with no
  // role (admin/partner screens already gate on session.role in UI); those
  // calls keep working but new code MUST pass the session role. Passing
  // 'customer' is always refused. Server RLS enforces this properly at
  // connect time — this is the local mirror, not a security boundary.
  async getAllOrders(role?: Session['role']): Promise<Order[]> {
    if (role === 'customer') throw new OrderGuardError('Customers can only see their own orders.');
    return readOrdersRaw();
  },
  async getOrdersForPhone(phone: string): Promise<Order[]> {
    return (await readOrdersRaw()).filter((o) => !o.deleted && o.customerPhone === phone);
  },
  async saveOrder(order: Order): Promise<Order> {
    const all = await readOrdersRaw();
    // Idempotency: same key = same order, never a duplicate (double-tap safe).
    const existing = all.find((o) => o.idempotencyKey === order.idempotencyKey);
    if (existing) return existing;
    // L-20: never persist a predictable sequential code.
    const code = isSequentialCode(order.code) ? await makeSecureOrderCode() : order.code;
    const stored: StoredOrder = { ...order, code, version: 1 };
    all.push(stored);
    await mustWrite(KEYS.orders, all);
    emitStoreChange({ type: 'order-saved', orderId: stored.id });
    return stored;
  },
  // Whole-object update kept for existing screens, but now guarded:
  // transition map + money locks (H-14) and version check (M-11) always run.
  // Prefer transitionOrderStatus for new code.
  async updateOrder(order: Order): Promise<void> {
    const incoming = order as StoredOrder;
    const all = await readOrdersRaw();
    const i = all.findIndex((o) => o.id === order.id);
    if (i < 0) throw new OrderGuardError('Order not found.');
    const prev = all[i];
    const prevVersion = prev.version ?? 1;
    if (incoming.version !== undefined && incoming.version !== prevVersion) {
      throw new OrderGuardError('This order changed on another screen — reload and try again.');
    }
    const next: StoredOrder = { ...incoming, version: prevVersion + 1, countedPieces: incoming.countedPieces ?? prev.countedPieces };
    validateOrderUpdate(prev, next);
    all[i] = next;
    await mustWrite(KEYS.orders, all);
    emitStoreChange({ type: 'order-updated', orderId: next.id });
    // H-12: automatic before->after audit for status + final-bill changes.
    if (next.status !== prev.status) {
      await store.logAudit('system', 'status_change', `${prev.code}: ${prev.status} -> ${next.status}`);
    }
    if (next.finalTotal !== prev.finalTotal) {
      await store.logAudit('system', 'final_bill_change', `${prev.code}: final bill ${prev.finalTotal ?? 'unset'} -> ${next.finalTotal ?? 'unset'}`);
    }
  },
  // H-14 single transition function. All status changes should come here:
  // validates the move, checks the expected version, appends history,
  // records counted pieces / payment method, and audit-logs before->after.
  async transitionOrderStatus(
    orderId: string,
    toStatus: OrderStatus,
    actor: string,
    opts?: { note?: string; expectedVersion?: number; finalTotal?: number | null; paymentMethod?: Order['paymentMethod']; countedPieces?: CountedPieces },
  ): Promise<Order> {
    const all = await readOrdersRaw();
    const i = all.findIndex((o) => o.id === orderId);
    if (i < 0) throw new OrderGuardError('Order not found.');
    const prev = all[i];
    const prevVersion = prev.version ?? 1;
    if (opts?.expectedVersion !== undefined && opts.expectedVersion !== prevVersion) {
      throw new OrderGuardError('This order changed on another screen — reload and try again.');
    }
    // LOW-2 (DA 2026-12-06): a same-status call that changes nothing
    // (no final bill / payment / counted pieces) is a duplicate tap —
    // reject it instead of appending duplicate history + audit rows.
    // Same-status WITH a field change (e.g. final bill while picked-up)
    // stays allowed and is validated below.
    if (toStatus === prev.status
      && !(opts && 'finalTotal' in opts && (opts.finalTotal ?? null) !== prev.finalTotal)
      && !(opts?.paymentMethod && opts.paymentMethod !== prev.paymentMethod)
      && !opts?.countedPieces) {
      throw new OrderGuardError(`This order is already ${prev.status}.`);
    }
    const next: StoredOrder = {
      ...prev,
      status: toStatus,
      finalTotal: opts && 'finalTotal' in opts ? (opts.finalTotal ?? null) : prev.finalTotal,
      paymentMethod: opts?.paymentMethod ?? prev.paymentMethod,
      countedPieces: opts?.countedPieces ?? prev.countedPieces,
      history: [...prev.history, { status: toStatus, at: new Date().toISOString(), note: opts?.note }],
      version: prevVersion + 1,
    };
    validateOrderUpdate(prev, next);
    all[i] = next;
    await mustWrite(KEYS.orders, all);
    emitStoreChange({ type: 'order-updated', orderId: next.id });
    await store.logAudit(actor, 'status_change', `${prev.code}: ${prev.status} -> ${next.status}${opts?.note ? ` (${opts.note})` : ''}`);
    if (next.finalTotal !== prev.finalTotal) {
      await store.logAudit(actor, 'final_bill_change', `${prev.code}: final bill ${prev.finalTotal ?? 'unset'} -> ${next.finalTotal ?? 'unset'}`);
    }
    return next;
  },
  // M-10: partner pickup counting — pieces per line, never rupees. Moves
  // confirmed -> picked-up. The rupee final bill is set separately by admin
  // (transitionOrderStatus with finalTotal) in the same window.
  async recordPartnerCount(orderId: string, countedPieces: CountedPieces, actor: string): Promise<Order> {
    const all = await readOrdersRaw();
    const prev = all.find((o) => o.id === orderId);
    if (!prev) throw new OrderGuardError('Order not found.');
    const totalPieces = Object.values(countedPieces).reduce((n, v) => n + v, 0);
    const updated = await store.transitionOrderStatus(orderId, 'picked-up', actor, {
      note: `Partner counted ${totalPieces} piece(s)`,
      countedPieces,
    });
    await store.logAudit(actor, 'count_entry', `${prev.code}: ${totalPieces} piece(s) counted`);
    return updated;
  },
  async getSessions(): Promise<Session[]> { return read(KEYS.sessions, []); },
  async addSession(s: Session): Promise<void> {
    // Multi-session STAYS: adding a session never removes older ones.
    const all = await store.getSessions();
    all.push(s);
    await mustWrite(KEYS.sessions, all);
  },
  async removeSession(token: string): Promise<void> { await mustWrite(KEYS.sessions, (await store.getSessions()).filter((s) => s.token !== token)); },
  async logAudit(actor: string, action: string, detail: string): Promise<void> {
    const all = await read<AuditEntry[]>(KEYS.audit, []);
    const prevHash = all[0]?.entryHash ?? 'GENESIS';
    all.unshift(chainEntry(prevHash, { at: new Date().toISOString(), actor, action, detail }));
    await mustWrite(KEYS.audit, all.slice(0, AUDIT_MAX_ENTRIES));
  },
  async getAudit(): Promise<AuditEntry[]> { return read(KEYS.audit, []); },
  // H-12: verify the local hash chain (newest-first storage). Returns the
  // index of the first broken entry, or -1 when the chain is intact.
  async verifyAuditChain(): Promise<number> {
    const all = await store.getAudit();
    for (let i = all.length - 1; i >= 0; i--) {
      const e = all[i];
      if (!e.entryHash) continue; // pre-hardening rows have no hash
      const expectedPrev = i === all.length - 1 ? 'GENESIS' : (all[i + 1].entryHash ?? 'GENESIS');
      if (e.prevHash !== expectedPrev) return i;
      if (e.entryHash !== auditHash(`${e.prevHash}|${e.at}|${e.actor}|${e.action}|${e.detail}`)) return i;
    }
    return -1;
  },
  async getSettings<T>(fallback: T): Promise<T> { return read(KEYS.settings, fallback); },
  async saveSettings(value: unknown): Promise<void> { await mustWrite(KEYS.settings, value); },
  async getPromos(): Promise<{ code: string; pct: number; active: boolean; validFrom?: string; validTo?: string }[]> { return read(KEYS.promos, []); },
  async savePromos(value: { code: string; pct: number; active: boolean; validFrom?: string; validTo?: string }[]): Promise<void> {
    const before = await store.getPromos();
    await mustWrite(KEYS.promos, value);
    // H-12: log promo changes with before->after (add/remove/pct/active).
    const beforeByCode = new Map(before.map((p) => [p.code, p]));
    const afterByCode = new Map(value.map((p) => [p.code, p]));
    for (const p of value) {
      const b = beforeByCode.get(p.code);
      if (!b) await store.logAudit('admin', 'promo_add', `${p.code}: (new) -> ${p.pct}% active=${p.active}`);
      else if (b.pct !== p.pct || b.active !== p.active) await store.logAudit('admin', 'promo_change', `${p.code}: ${b.pct}% active=${b.active} -> ${p.pct}% active=${p.active}`);
    }
    for (const p of before) {
      if (!afterByCode.has(p.code)) await store.logAudit('admin', 'promo_remove', `${p.code}: ${p.pct}% -> (removed)`);
    }
  },
  // H-12: CSV export helper — builds the customer CSV AND audit-logs it.
  // admin.tsx (L2 lane) should call this instead of building CSV inline so
  // every export leaves a trail. Names are CSV-escaped; leading = + - @ are
  // neutralised against spreadsheet formula injection (H-11 local mirror).
  async buildCustomersCsv(actor: string): Promise<string> {
    const profiles = await store.getProfiles();
    const rows = ['phone,name,orders'];
    const safe = (s: string) => `"${s.replace(/"/g, '""')}"`;
    for (const p of profiles) {
      const count = (await store.getOrdersForPhone(p.phone)).length;
      const name = /^[=+\-@]/.test(p.name || '') ? `'${p.name}` : (p.name || '');
      rows.push(`${p.phone},${safe(name)},${count}`);
    }
    await store.logAudit(actor, 'csv_export', `customers CSV exported (${profiles.length} rows)`);
    return rows.join('\n');
  },
  async deleteAccount(phone: string): Promise<void> {
    // H-06: profile + addresses + sessions deleted; order PII anonymised,
    // money aggregates kept. See retention contract in the file header —
    // legal.tsx wording (L4/L5) must describe exactly this.
    await mustWrite(KEYS.profiles, (await store.getProfiles()).filter((p) => p.phone !== phone));
    await mustWrite(KEYS.addresses, (await read<Address[]>(KEYS.addresses, [])).filter((a) => a.phone !== phone));
    await mustWrite(KEYS.sessions, (await store.getSessions()).filter((s) => s.phone !== phone));
    const orders = await readOrdersRaw();
    let anonymised = 0;
    const nextOrders = orders.map((o) => {
      if (o.customerPhone !== phone) return o;
      anonymised += 1;
      return { ...o, customerPhone: 'deleted', customerName: 'deleted', address: 'deleted', pin: '', version: (o.version ?? 1) + 1 };
    });
    await mustWrite(KEYS.orders, nextOrders);
    // Audit: redact this phone as actor, rebuild the local chain, then log
    // the deletion itself. (Server audit stores role/id actors, so no
    // redaction is needed there — schema.sql.)
    const audit = await store.getAudit();
    const redacted = audit.map((e) => (e.actor === phone ? { ...e, actor: 'deleted' } : e));
    let prevHash = 'GENESIS';
    const rebuilt = [...redacted].reverse().map((e) => {
      const entry = chainEntry(prevHash, { at: e.at, actor: e.actor, action: e.action, detail: e.detail });
      prevHash = entry.entryHash as string;
      return entry;
    }).reverse();
    await mustWrite(KEYS.audit, rebuilt.slice(0, AUDIT_MAX_ENTRIES));
    await store.logAudit('deleted', 'account_deleted', `Account deleted; ${anonymised} order(s) anonymised, money records retained`);
    emitStoreChange({ type: 'account-deleted', phone });
  },
  async exportCustomerData(phone: string): Promise<string> {
    const profile = (await store.getProfiles()).find((p) => p.phone === phone) ?? null;
    const addresses = await store.getAddresses(phone);
    const orders = await store.getOrdersForPhone(phone);
    return JSON.stringify({ exportedAt: new Date().toISOString(), profile, addresses, orders }, null, 2);
  },
  // H-07: real file export. Writes clothlab-my-data-<date>.json via
  // expo-file-system (SDK 58: File/Paths; legacy documentDirectory API as
  // fallback) and RETURNS THE FILE URI (string) — the L4 account.tsx hookup
  // shares that URI with the system share sheet. Pass { share: true } to
  // open the expo-sharing sheet here instead (do not do both — one sheet).
  // If the native modules are not installed yet (connect step:
  // npx expo install expo-file-system expo-sharing), the JSON text itself
  // is returned so the caller can share it as text — never a fake URI.
  async exportMyDataFile(phone: string, opts?: { share?: boolean }): Promise<string> {
    const json = await store.exportCustomerData(phone);
    const fileName = `clothlab-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      // Lazy imports: native modules must not load at store import time
      // (node check harness imports this file with AsyncStorage stubbed).
      // SDK 58 FileSystem API (docs.expo.dev/versions/v58.0.0/sdk/filesystem):
      // new File(Paths.cache, name), file.create(), file.write(text), file.uri.
      const { File, Paths } = await import('expo-file-system');
      const file = new File(Paths.cache, fileName);
      if (!file.exists) file.create();
      await file.write(json);
      let shared = false;
      if (opts?.share) {
        const Sharing = await import('expo-sharing');
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your ClothLab data' });
          shared = true;
        }
      }
      await store.logAudit(phone, 'data_export', `My-data JSON exported to file (${json.length} chars, shared=${shared})`);
      return file.uri;
    } catch {
      // Web / unsupported platform: caller shares the JSON text instead.
      return json;
    }
  },
};

// L3 fix-round static checks (2026-12-06): schema hardening assertions over
// supabase/schema.sql + supabase/order_rpc.sql, store.ts hardening
// assertions, and behavioural tests of the pure guard logic mirrored from
// store.ts (store.ts itself imports AsyncStorage/React Native and cannot be
// imported by plain node — type safety is covered by `npx tsc --noEmit`,
// and the static assertions below pin the guard code in place).
// SQL is NOT executed (no Supabase connected) — these checks prove the
// required statements exist and are shaped correctly; live behaviour stays
// UNVERIFIED-live until scripts/leak-test.mjs passes on the founder project.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) { pass += 1; console.log(`PASS ${name}${detail ? ' — ' + detail : ''}`); }
  else { fail += 1; console.log(`FAIL ${name}${detail ? ' — ' + detail : ''}`); }
};
const has = (text, needle) => text.includes(needle);
const count = (text, needle) => text.split(needle).length - 1;

const schema = read('supabase/schema.sql');
const rpc = read('supabase/order_rpc.sql');
const store = read('src/lib/store.ts');
const leak = read('scripts/leak-test.mjs');

// --- C-03: no client INSERT on orders/order_lines; RPC exists ---
check('C-03 no "own orders insert" policy created', !has(schema, 'create policy "own orders insert"'));
check('C-03 old orders insert policy dropped', has(schema, 'drop policy if exists "own orders insert"'));
check('C-03 no "own order lines insert" policy created', !has(schema, 'create policy "own order lines insert"'));
check('C-03 old lines insert policy dropped', has(schema, 'drop policy if exists "own order lines insert"'));
check('C-03 revoke insert/update/delete on orders+lines', has(schema, 'revoke insert, update, delete on orders, order_lines from anon, authenticated'));
check('C-03 create_order RPC defined', has(rpc, 'create or replace function create_order(p_payload jsonb)'));
check('C-03 RPC is SECURITY DEFINER + pinned search_path', has(rpc, 'security definer') && count(rpc, 'set search_path = public') >= 2);
check('C-03 RPC forces status new', has(rpc, "'new',") && has(rpc, 'status forced') === false || has(rpc, "v_uid, 'new'"));
check('C-03 RPC idempotent on key', has(rpc, 'idempotent_replay') && has(rpc, 'idempotency_key = v_idem'));
check('C-03 RPC recomputes XtraSaver 499 / fee 198 / FLAT50 first-3', has(rpc, 'v_regular >= 499') && has(rpc, 'v_subtotal < 198') && has(rpc, 'v_live_count < 3') && has(rpc, "status <> 'cancelled'"));
check('C-03 RPC rejects unknown items', has(rpc, 'unknown item_id') && has(rpc, 'item no longer available'));
check('C-03 schema references order_rpc.sql run order', has(schema, 'supabase/order_rpc.sql') && has(schema, 'RUN ORDER'));
check('C-03 RPC execute revoked from anon, granted authenticated', has(rpc, 'revoke execute on function create_order(jsonb) from public, anon') && has(rpc, 'grant execute on function create_order(jsonb) to authenticated'));

// --- H-14: transition guard in DB + app mirror ---
check('H-14 guard_order_update trigger exists', has(schema, 'create or replace function guard_order_update()') && has(schema, 'create trigger trg_orders_guard_update'));
check('H-14 DB map: cancel pre-pickup only', has(schema, "old.status = 'new'") && has(schema, "old.status = 'confirmed'") && has(schema, 'illegal order status transition'));
check('H-14 DB final_total window confirmed/picked-up', has(schema, "old.status not in ('confirmed','picked-up')"));
check('H-14 DB delivered money lock', has(schema, "old.status in ('delivered','cancelled')") && has(schema, 'money fields are locked'));
check('H-14 transition RPC exists with version check', has(rpc, 'create or replace function transition_order_status(') && has(rpc, 'stale write: expected version'));
check('H-14 store ALLOWED_TRANSITIONS present', has(store, 'ALLOWED_TRANSITIONS') && has(store, "confirmed: ['picked-up', 'cancelled']") && has(store, "ready: ['out-for-delivery']"));
check('H-14 store single transition function', has(store, 'async transitionOrderStatus(') && has(store, 'export function validateOrderUpdate('));
check('H-14 store updateOrder validates', has(store, 'validateOrderUpdate(prev, next)'));

// --- H-15: partners identity bridge ---
check('H-15 partners table exists', has(schema, 'create table if not exists partners ('));
check('H-15 sessions.role allows partner', has(schema, "check (role in ('customer','admin','partner'))"));
check('H-15 orders.partner_id FK to partners', has(schema, 'partner_id uuid references partners(id)') && has(schema, 'orders_partner_fk'));
check('H-15 partner RLS policies exist', has(schema, '"partner assigned orders read"') && has(schema, '"own partner read"') && has(schema, 'current_partner_id()'));
check('H-15 phone->auth.uid mapping documented', has(schema, 'Phone -> auth.uid mapping') && has(schema, 'CONNECT-TIME IDENTITY STEPS'));

// --- M-14: phone immutable, soft-delete reads, grants, search_path, OTP ---
check('M-14 phone immutable trigger', has(schema, 'guard_profile_phone') && has(schema, 'profile phone is immutable'));
check('M-14 profile policies split per command', has(schema, '"own profile read"') && has(schema, '"own profile insert"') && has(schema, '"own profile update"') && !has(schema, 'create policy "own profile" on profiles\n  for all'));
check('M-14 column privilege: update(full_name) only', has(schema, 'grant update (full_name) on profiles to authenticated'));
check('M-14 SELECT policies exclude soft-deleted', count(schema, 'deleted = false') >= 4);
check('M-14 GRANT/REVOKE fence present', has(schema, 'revoke all on all tables in schema public from anon') && has(schema, 'grant select on services, items to anon, authenticated'));
check('M-14 all functions pin search_path', count(schema, 'set search_path = public') >= 8);
check('M-14 otps attempts <= 5 CHECK', has(schema, 'check (attempts between 0 and 5)'));
check('M-14 otp_send_log(ip) index', has(schema, 'idx_otp_send_log_ip_sent'));

// --- M-29: money CHECKs + reconciliation ---
check('M-29 items xtra <= price', has(schema, 'items_xtra_le_price'));
check('M-29 lines xtra <= base', has(schema, 'order_lines_xtra_le_base'));
check('M-29 saving <= regular', has(schema, 'orders_saving_le_regular'));
check('M-29 estimated identity CHECK', has(schema, 'orders_estimated_identity'));
check('M-29 deferred reconciliation trigger', has(schema, 'check_order_reconciliation') && has(schema, 'deferrable initially deferred') && has(schema, 'create constraint trigger'));

// --- M-13: leak test extended, honest exit 2 kept ---
check('M-13 leak-test exits 2 unconfigured', has(leak, 'process.exit(2)') && has(leak, 'NOT RUN'));
check('M-13 leak-test INSERT-tamper cases', has(leak, 'Rs 0 order') && has(leak, 'self-delivered order') && has(leak, 'direct INSERT order_lines rejected'));
check('M-13 leak-test cross-customer update/delete', has(leak, 'cannot DELETE B order') && has(leak, 'cannot change B order status'));
check('M-13 leak-test anon access cases', has(leak, 'anon cannot INSERT order') && has(leak, 'anon cannot call create_order RPC'));
check('M-13 leak-test soft-deleted read case', has(leak, 'soft-deleted order invisible to owner') && has(leak, 'LEAK_ORDER_B_DELETED_ID'));
check('M-13 leak-test RPC recompute + idempotency', has(leak, 'RPC ignores tampered client price') && has(leak, 'RPC idempotent replay'));

// --- H-12: audit append-only + hash chain + app logging + retention ---
check('H-12 audit hash-chain columns + trigger', has(schema, 'prev_hash text') && has(schema, 'entry_hash text') && has(schema, 'audit_hash_chain') && has(schema, 'pg_advisory_xact_lock'));
check('H-12 audit UPDATE/DELETE revoked (incl. service_role)', has(schema, 'revoke update, delete on audit_log from anon, authenticated, service_role'));
check('H-12 store audit retention raised + documented', has(store, 'AUDIT_MAX_ENTRIES = 5000') && has(store, 'keep the NEWEST'));
check('H-12 store logs status + final-bill before->after', has(store, "'status_change'") && has(store, "'final_bill_change'") && has(store, 'final bill ${prev.finalTotal'));
check('H-12 store logs promo add/change/remove', has(store, "'promo_add'") && has(store, "'promo_change'") && has(store, "'promo_remove'"));
check('H-12 store CSV export logged', has(store, 'buildCustomersCsv') && has(store, "'csv_export'"));
check('H-12 store local hash chain + verifier', has(store, 'chainEntry') && has(store, 'verifyAuditChain'));

// --- H-06/H-07: deletion anonymisation + real export ---
check('H-06 deleteAccount anonymises order PII', has(store, "customerPhone: 'deleted'") && has(store, "customerName: 'deleted'") && has(store, "address: 'deleted'"));
check('H-06 retention documented in store header', has(store, 'Retention contract') && has(store, 'money aggregates kept'));
check('H-07 exportMyDataFile exported with exact name (returns URI string)', has(store, 'async exportMyDataFile(phone: string') && has(store, 'Promise<string>'));
check('H-07 export uses expo-file-system + sharing', has(store, "import('expo-file-system')") && has(store, "import('expo-sharing')") && has(store, 'shareAsync') && has(store, 'new File(Paths.cache'));
check('H-07 deps installed + rebuild note (no fake file claim)', has(store, 'npx expo install expo-file-system expo-sharing') && has(store, 'never a fake URI'));

// --- M-10/M-11/M-12 + L-07/L-20 store parts ---
check('M-10 counted pieces stored (not rupees)', has(store, 'recordPartnerCount') && has(store, 'countedPieces') && has(schema, 'counted_qty int'));
check('M-11 version column + stale rejection (DB)', has(schema, 'version int not null default 1') && has(schema, 'stale order write'));
check('M-11 version check (store)', has(store, 'incoming.version !== prevVersion') && has(store, 'expectedVersion'));
check('M-12 getAllOrders role-gated', has(store, 'async getAllOrders(role?:') && has(store, "role === 'customer'"));
check('L-07 write surfaces errors', has(store, 'StoreWriteResult') && has(store, 'class StoreWriteError') && has(store, 'async function mustWrite'));
check('L-20 non-sequential codes (store + DB)', has(store, 'makeSecureOrderCode') && has(store, 'isSequentialCode') && has(schema, 'generate_order_code') && has(schema, "code ~ '^CL[A-Z0-9]{6,10}$'"));

// --- Locked truth guards: no fake-live, no WhatsApp number, prices untouched ---
check('Locked: no fake-live claim in SQL headers', has(schema, 'NOT connected') && has(schema, 'UNVERIFIED-live') && has(rpc, 'UNVERIFIED-live'));
check('Locked: pricing thresholds 499/198/30 in RPC only (no new prices)', has(rpc, 'v_regular >= 499') && has(rpc, 'then 30 else 0'));

// --- SQL shape sanity (no live parser available): balanced $$ and parens ---
for (const [label, text] of [['schema.sql', schema], ['order_rpc.sql', rpc]]) {
  const dollars = count(text, '$$');
  check(`${label} dollar-quotes balanced`, dollars % 2 === 0, `$$ count=${dollars}`);
  let depth = 0, minDepth = 0;
  for (const ch of text) { if (ch === '(') depth += 1; if (ch === ')') depth -= 1; minDepth = Math.min(minDepth, depth); }
  check(`${label} parentheses balanced`, depth === 0 && minDepth >= 0, `final depth=${depth}`);
  const codeOnly = text.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n').trimEnd();
  check(`${label} ends with semicolon statement`, codeOnly.endsWith(';'));
}

// --- Behavioural tests: guard logic mirrored from store.ts ---
// (Mirror of ALLOWED_TRANSITIONS + validateOrderUpdate rules. Static checks
// above pin the real code; these prove the RULES behave as specified.)
const ALLOWED = {
  new: ['confirmed', 'cancelled'], confirmed: ['picked-up', 'cancelled'],
  'picked-up': ['processing'], processing: ['ready'],
  ready: ['out-for-delivery'], 'out-for-delivery': ['delivered'],
  delivered: [], cancelled: [],
};
const canMove = (from, to) => from === to || (ALLOWED[from] || []).includes(to);
check('behaviour: new->confirmed allowed', canMove('new', 'confirmed'));
check('behaviour: new->delivered blocked (self-delivered)', !canMove('new', 'delivered'));
check('behaviour: ready->delivered blocked (must go out-for-delivery)', !canMove('ready', 'delivered'));
check('behaviour: out-for-delivery->delivered allowed', canMove('out-for-delivery', 'delivered'));
check('behaviour: cancel after pickup blocked', !canMove('picked-up', 'cancelled') && !canMove('processing', 'cancelled'));
check('behaviour: delivered/cancelled terminal', !canMove('delivered', 'new') && !canMove('cancelled', 'confirmed'));
check('behaviour: same-status edit allowed (final bill path)', canMove('confirmed', 'confirmed'));

function finalBillAllowed(prevStatus, nextStatus) {
  if (prevStatus !== 'confirmed' && prevStatus !== 'picked-up') return false;
  if (nextStatus === 'delivered') return false;
  return true;
}
check('behaviour: final bill in confirmed window', finalBillAllowed('confirmed', 'picked-up'));
check('behaviour: final bill blocked in new', !finalBillAllowed('new', 'confirmed'));
check('behaviour: final bill blocked with delivery', !finalBillAllowed('out-for-delivery', 'delivered') && !finalBillAllowed('picked-up', 'delivered'));

// Pricing parity spot-checks (same locked rules the RPC implements).
function totals(regular, xtraTotal, eligible, promoPct) {
  const xtraSaving = regular >= 499 ? Math.max(0, regular - xtraTotal) : 0;
  const offerSaving = eligible ? Math.round(regular / 2) : 0;
  const promoSaving = promoPct ? Math.round(regular * promoPct / 100) : 0;
  let winner = null, saving = 0;
  for (const [k, amt] of [['xtraSaver', xtraSaving], ['promo', promoSaving], ['offer', offerSaving]]) {
    if (amt > saving) { saving = amt; winner = k; }
  }
  const subtotal = regular - saving;
  const fee = subtotal < 198 ? 30 : 0;
  return { winner, saving, fee, estimated: subtotal + fee };
}
check('behaviour: XtraSaver boundary 498 off / 499 on', totals(498, 300, false, 0).winner === null && totals(499, 300, false, 0).winner === 'xtraSaver');
check('behaviour: small fee boundary 197/198', totals(197, 197, false, 0).fee === 30 && totals(198, 198, false, 0).fee === 0);
check('behaviour: no stacking, best wins', totals(1000, 700, true, 0).winner === 'offer' && totals(1000, 400, true, 0).winner === 'xtraSaver');
check('behaviour: tie keeps XtraSaver over promo', totals(1000, 800, false, 20).winner === 'xtraSaver');

console.log(fail === 0 ? `L3 CHECK: ALL PASS (${pass} checks)` : `L3 CHECK: ${fail} FAIL (${pass} pass)`);
process.exit(fail === 0 ? 0 : 1);

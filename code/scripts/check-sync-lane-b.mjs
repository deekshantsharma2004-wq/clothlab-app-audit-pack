// Lane B checks (2026-12-06): two-way sync layer + 3 Guardian code fixes.
//   (1) supabase.ts role from app_metadata ONLY (user_metadata ignored).
//   (2) Order codes from CSPRNG bytes (expo-crypto in app; Node WebCrypto
//       here through the same code path) — non-sequential, CL + 8 format.
//   (3) Login copy is mode-aware (sms / pilot test / unavailable).
// Plus: valid/invalid 7-stage transitions, accept/reject/cancel rules,
// sync round-trip local (admin action -> customer view model reflects),
// conflict rule (server wins money, last-write-wins rest), honest local
// sync status. Runs the REAL transpiled modules with AsyncStorage stubbed
// (same harness as check-orders.mjs). No backend is connected — the
// Supabase adapter checks prove it stays honestly inert unconfigured.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'cl-lane-b-'));

function loadTs(relPath, outName, rewrites = {}) {
  const src = readFileSync(join(root, relPath), 'utf8');
  let out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  out = out.replace(/from\s+(['"])\.\/([A-Za-z0-9_-]+)\1/g, 'from $1./$2.mjs$1');
  for (const [from, to] of Object.entries(rewrites)) out = out.split(from).join(to);
  writeFileSync(join(tmp, outName), out);
}

let ok = true;
const check = (n, c, d) => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} — ${d}`); if (!c) ok = false; };
const throws = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };

try {
  for (const f of ['types', 'pricing', 'config', 'orders', 'slots', 'securityCore', 'supabase']) loadTs(`src/lib/${f}.ts`, `${f}.mjs`);
  writeFileSync(join(tmp, 'async-storage-stub.mjs'), `
    const mem = new Map();
    export default {
      getItem: async (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: async (k, v) => { mem.set(k, String(v)); },
      removeItem: async (k) => { mem.delete(k); },
    };
  `);
  loadTs('src/lib/store.ts', 'store.mjs', { '@react-native-async-storage/async-storage': './async-storage-stub.mjs' });
  loadTs('src/lib/sync.ts', 'sync.mjs');

  const supa = await import(pathToFileURL(join(tmp, 'supabase.mjs')).href);
  const storeMod = await import(pathToFileURL(join(tmp, 'store.mjs')).href);
  const sync = await import(pathToFileURL(join(tmp, 'sync.mjs')).href);
  const { store, makeSecureOrderCode, orderCodeFromBytes, ORDER_CODE_ALPHABET } = storeMod;

  // --- Guardian fix 1: role from app_metadata ONLY -------------------------
  {
    const selfPromoted = supa.parseServerSession({ phone: '+919876543210', user_metadata: { role: 'admin' } });
    check('G1 user_metadata.role=admin is IGNORED (customer)', selfPromoted?.role === 'customer', `role=${selfPromoted?.role}`);
    const admin = supa.parseServerSession({ phone: '9876543210', app_metadata: { role: 'admin' }, user_metadata: { role: 'customer' } });
    check('G1 app_metadata.role=admin honoured', admin?.role === 'admin' && admin?.phone === '9876543210', `role=${admin?.role}`);
    const partner = supa.parseServerSession({ phone: '9876543210', app_metadata: { role: 'partner' } });
    check('G1 app_metadata.role=partner honoured', partner?.role === 'partner', `role=${partner?.role}`);
    const junk = supa.parseServerSession({ phone: '9876543210', app_metadata: { role: 'superuser' } });
    check('G1 unknown app_metadata role falls back to customer', junk?.role === 'customer', `role=${junk?.role}`);
    const metaPhone = supa.parseServerSession({ user_metadata: { phone: '9876543210', role: 'admin' } });
    check('G1 phone only from server field (user_metadata phone ignored)', metaPhone === null, 'no top-level phone -> null');
    check('G1 garbage payload -> null', supa.parseServerSession(null) === null && supa.parseServerSession('x') === null, 'fails closed');
    const unconfigured = await supa.verifyServerSession('a.b.c');
    check('G1 verifyServerSession fails closed unconfigured', unconfigured === null && supa.backendConfig.isConfigured === false, 'no backend -> null');
  }

  // --- Guardian fix 2: CSPRNG order codes ----------------------------------
  {
    check('G2 alphabet is exactly 32 chars (uniform byte mapping)', ORDER_CODE_ALPHABET.length === 32 && 256 % ORDER_CODE_ALPHABET.length === 0, `len=${ORDER_CODE_ALPHABET.length}`);
    check('G2 orderCodeFromBytes deterministic', orderCodeFromBytes(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7])) === 'CLABCDEFGH', orderCodeFromBytes(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7])));
    check('G2 orderCodeFromBytes byte 255 -> last symbol', orderCodeFromBytes(new Uint8Array([255, 255, 255, 255, 255, 255, 255, 255])) === 'CL99999999', '255 % 32 = 31');
    check('G2 orderCodeFromBytes short input -> null', orderCodeFromBytes(new Uint8Array([1, 2])) === null, 'needs 8 bytes');
    const format = /^CL[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
    const codes = [];
    for (let i = 0; i < 200; i++) codes.push(await makeSecureOrderCode());
    check('G2 200 generated codes all match CL+8 format', codes.every((c) => format.test(c)), codes.slice(0, 3).join(', '));
    check('G2 no generated code is sequential CL+6digits', codes.every((c) => !/^CL\d{6}$/.test(c)), 'non-sequential');
    check('G2 codes are unique in 200 samples', new Set(codes).size === 200, `unique=${new Set(codes).size}`);
    const fromNodeBytes = orderCodeFromBytes(randomBytes(8));
    check('G2 Node CSPRNG bytes produce valid code', format.test(fromNodeBytes ?? ''), fromNodeBytes);
  }

  // --- Sync status: honest local mode ---------------------------------------
  {
    sync.initSync();
    const st = sync.getSyncStatus();
    check('sync status is local + honest label', st.mode === 'local' && st.isConfigured === false && st.label === 'Local only — backend not connected', st.label);
    check('sync pending is 0 in local mode (nothing queued)', st.pendingCount === 0, `pending=${st.pendingCount}`);
    const r = await sync.syncNow();
    check('syncNow in local mode is honest skip, not fake success', r.ok === false && r.skipped === true && r.reason === 'local-mode', JSON.stringify(r));
    check('adapter in force is local', sync.getSyncAdapter().mode === 'local', sync.getSyncAdapter().mode);
  }

  // --- Order actions: accept / reject / cancel / advance --------------------
  const PHONE = '9876543210';
  const mkOrder = (id, key) => ({
    id, code: 'CL000001', idempotencyKey: key, customerPhone: PHONE, customerName: 'Test',
    address: 'Jaipur', pin: '302001',
    lines: [{ key: 'wash-and-iron||Shirt|', serviceSlug: 'wash-and-iron', serviceName: 'Wash & Iron', itemName: 'Shirt', groupName: null, variantName: null, unit: 'piece', price: 30, xtraPrice: null, qty: 2, basePrice: 30, appliedPrice: 30, lineTotal: 60 }],
    regularTotal: 60, savingLabel: 'No saving applied', smallOrderFee: 30, estimatedTotal: 90,
    finalTotal: null, finalBillApproved: null, promoCode: null, offerFirst3: false, offerExcluded: false,
    pickupDate: '2026-12-07', pickupSlot: '10 AM – 12 PM', status: 'new',
    history: [{ status: 'new', at: new Date().toISOString() }], partnerId: null,
    paymentMethod: 'cash-on-delivery', createdAt: new Date().toISOString(),
  });

  const saved = await store.saveOrder(mkOrder('ord_lb1', 'lb-k1'));
  check('saveOrder rewrites sequential code to CSPRNG code', /^CL[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(saved.code), saved.code);

  // Round-trip: admin accepts -> customer view model reflects immediately.
  {
    const before = await sync.listCustomerOrders(PHONE);
    check('round-trip: customer sees new order as placed', before.length === 1 && before[0].status === 'new', before[0]?.statusWording);
    await sync.acceptOrder(saved.id, 'admin');
    const after = await sync.listCustomerOrders(PHONE);
    check('round-trip: admin accept reflects in customer view', after[0].status === 'confirmed' && after[0].statusWording === 'Pickup scheduled', after[0]?.statusWording);
    const raw = await store.getOrdersForPhone(PHONE);
    check('round-trip: timeline/my-orders source (getOrdersForPhone) agrees', raw[0].status === 'confirmed' && raw[0].history.length === 2, `history=${raw[0].history.length}`);
    const err = await throws(() => sync.acceptOrder(saved.id, 'admin'));
    check('accept twice rejected', err !== null && /Only a new order/.test(err.message), err?.message);
  }

  // Full 7-stage walk + illegal jumps.
  {
    await sync.advanceOrder(saved.id, 'partner'); // confirmed -> picked-up
    await sync.transitionOrder(saved.id, 'processing', 'partner');
    await sync.advanceOrder(saved.id, 'partner'); // -> ready
    const jump = await throws(() => sync.transitionOrder(saved.id, 'delivered', 'partner'));
    check('illegal jump ready->delivered blocked', jump !== null && /cannot move/.test(jump.message), jump?.message);
    await sync.advanceOrder(saved.id, 'partner'); // -> out-for-delivery
    await sync.advanceOrder(saved.id, 'partner'); // -> delivered
    const end = await throws(() => sync.advanceOrder(saved.id, 'partner'));
    check('advance past delivered blocked', end !== null && /cannot move further/.test(end.message), end?.message);
    const view = (await sync.listCustomerOrders(PHONE))[0];
    check('round-trip: delivered reflected for customer, cancel closed', view.status === 'delivered' && view.canCancel === false, view.statusWording);
    const cancelErr = await throws(() => sync.cancelOrder(saved.id, 'customer'));
    check('cancel after delivery blocked', cancelErr !== null, cancelErr?.message);
  }

  // Reject rules.
  {
    const o2 = await store.saveOrder(mkOrder('ord_lb2', 'lb-k2'));
    const noReason = await throws(() => sync.rejectOrder(o2.id, 'admin', '  '));
    check('reject without reason blocked', noReason !== null && /reason/.test(noReason.message), noReason?.message);
    const rejected = await sync.rejectOrder(o2.id, 'admin', 'Outside service area');
    check('reject new order -> cancelled with reason in history', rejected.status === 'cancelled' && /Rejected: Outside service area/.test(rejected.history.at(-1).note ?? ''), rejected.history.at(-1).note);
    const o3 = await store.saveOrder(mkOrder('ord_lb3', 'lb-k3'));
    await sync.acceptOrder(o3.id, 'admin');
    const lateReject = await throws(() => sync.rejectOrder(o3.id, 'admin', 'too late'));
    check('reject after accept blocked (reject is new-only)', lateReject !== null && /Only a new order/.test(lateReject.message), lateReject?.message);
    const cancelled = await sync.cancelOrder(o3.id, 'customer');
    check('cancel from confirmed allowed (pre-pickup)', cancelled.status === 'cancelled', cancelled.status);
  }

  // Pure transition helpers.
  {
    check('canTransition map spot-checks', sync.canTransition('new', 'confirmed') && !sync.canTransition('new', 'delivered') && !sync.canTransition('picked-up', 'cancelled') && sync.canTransition('ready', 'out-for-delivery'), '7-stage + pre-pickup cancel');
    check('nextStatus walks the flow', sync.nextStatus('new') === 'confirmed' && sync.nextStatus('out-for-delivery') === 'delivered' && sync.nextStatus('delivered') === null && sync.nextStatus('cancelled') === null, 'flow end = null');
    check('allowedNextStatuses from new', JSON.stringify(sync.allowedNextStatuses('new')) === JSON.stringify(['confirmed', 'cancelled']), sync.allowedNextStatuses('new').join(','));
  }

  // Conflict rule: server wins money, last-write-wins rest.
  {
    const base = { ...mkOrder('ord_cf', 'cf-k'), createdAt: '2026-12-06T09:00:00.000Z' };
    const local = { ...base, status: 'processing', regularTotal: 1, estimatedTotal: 1, history: [{ status: 'processing', at: '2026-12-06T12:00:00.000Z' }] };
    const server = { ...base, status: 'ready', regularTotal: 60, estimatedTotal: 90, history: [{ status: 'ready', at: '2026-12-06T11:00:00.000Z' }] };
    const merged = sync.resolveOrderConflict(local, server);
    check('conflict: server wins money fields', merged.regularTotal === 60 && merged.estimatedTotal === 90, `regular=${merged.regularTotal}`);
    check('conflict: newer local status wins (last-write-wins)', merged.status === 'processing', merged.status);
    const serverNewer = { ...server, history: [{ status: 'ready', at: '2026-12-06T13:00:00.000Z' }] };
    check('conflict: newer server status wins', sync.resolveOrderConflict(local, serverNewer).status === 'ready', 'server newer');
    check('orderUpdatedAt = latest history stamp', sync.orderUpdatedAt(local) === '2026-12-06T12:00:00.000Z', sync.orderUpdatedAt(local));
  }

  // --- Static invariants on real files ---------------------------------------
  {
    const read = (p) => readFileSync(join(root, p), 'utf8');
    const login = read('src/app/login.tsx');
    const storeSrc = read('src/lib/store.ts');
    const supaSrc = read('src/lib/supabase.ts');
    const syncSrc = read('src/lib/sync.ts');
    const pricing = read('src/lib/pricing.ts');

    check('G3 login copy is mode-aware via otpMode()', login.includes('otpMode()') && login.includes('OTP_COPY'), 'copy keyed by mode');
    check('G3 login has sms wording', login.includes('We will send a 6-digit code by SMS.'), 'sms mode');
    check('G3 login has pilot wording (no SMS promised)', login.includes('Pilot test mode: no SMS is sent yet'), 'test mode');
    check('G3 login has unavailable wording', login.includes('Login is not available right now — SMS login is still being set up.'), 'unavailable mode');
    check('G3 login has no unconditional SMS claim left', !login.includes('<Text style={styles.muted}>We will send'), 'old hard-coded line gone');
    check('G2 store.ts has no Math.random( left', !storeSrc.includes('Math.random('), 'CSPRNG only');
    check('G2 store.ts uses expo-crypto getRandomBytesAsync', storeSrc.includes('getRandomBytesAsync'), 'same source as otp.ts');
    check('G1 supabase.ts reads role from app_metadata only', supaSrc.includes('app_metadata?.role') && !supaSrc.includes('user_metadata?.role') && !supaSrc.includes('user_metadata?.phone'), 'user_metadata never trusted');
    check('sync.ts documents conflict rule', syncSrc.includes('SERVER WINS') && syncSrc.includes('LAST-WRITE-WINS'), 'documented in header');
    check('sync.ts honest local label', syncSrc.includes('Local only — backend not connected'), 'no fake-live');
    check('sync.ts wires real RPC name', syncSrc.includes('transition_order_status'), 'matches order_rpc.sql');
    check('locked: pricing untouched (FLAT50 cap still null)', pricing.includes('flat50CapRupees: null'), 'no price changes');
    check('locked: no WhatsApp digits in lane files', !/wa\.me\/\d|whatsapp[^\n]{0,40}\d{10}/i.test(storeSrc + supaSrc + syncSrc + login), 'no number published');
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (!ok) { console.log('LANE B CHECK: FAIL'); process.exit(1); }
console.log('LANE B CHECK: ALL PASS');

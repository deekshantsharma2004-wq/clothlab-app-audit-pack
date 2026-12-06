// Order-logic checks against the REAL src/lib modules (H-05: no copied
// logic, no tautologies). TS sources are transpiled with the project's own
// typescript package into a temp dir and imported from there. store.ts is
// tested for real with AsyncStorage swapped for an in-memory stub.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'cl-orders-'));

function loadTs(relPath, outName, rewrites = {}) {
  const src = readFileSync(join(root, relPath), 'utf8');
  let out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  out = out.replace(/from\s+(['"])\.\/([A-Za-z0-9_-]+)\1/g, 'from $1./$2.mjs$1');
  for (const [from, to] of Object.entries(rewrites)) out = out.split(from).join(to);
  writeFileSync(join(tmp, outName), out);
}

let ok = true;
const check = (n, c, d) => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} — ${d}`); if (!c) ok = false; };

try {
  for (const f of ['types', 'pricing', 'config', 'orders', 'slots']) loadTs(`src/lib/${f}.ts`, `${f}.mjs`);
  writeFileSync(join(tmp, 'async-storage-stub.mjs'), `
    const mem = new Map();
    export default {
      getItem: async (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: async (k, v) => { mem.set(k, String(v)); },
      removeItem: async (k) => { mem.delete(k); },
    };
  `);
  loadTs('src/lib/store.ts', 'store.mjs', { '@react-native-async-storage/async-storage': './async-storage-stub.mjs' });

  const orders = await import(pathToFileURL(join(tmp, 'orders.mjs')).href);
  const slots = await import(pathToFileURL(join(tmp, 'slots.mjs')).href);
  const { store } = await import(pathToFileURL(join(tmp, 'store.mjs')).href);
  const { resolveBasketLines, computeOfferEligibility, basketKeyFor, makeIdempotencyKey } = orders;
  const { isValidPickupSlot } = slots;

  const seed = JSON.parse(readFileSync(join(root, 'src/data/catalogue.json'), 'utf8'));
  const services = seed.services.filter((s) => s.visible);

  // --- Idempotent order placement via the REAL store (double-tap = one order) ---
  const baseOrder = { code: 'CL000001', idempotencyKey: 'k1', customerPhone: '9876543210', status: 'new', deleted: false };
  const o1 = await store.saveOrder({ ...baseOrder, id: 'ord_1' });
  const o2 = await store.saveOrder({ ...baseOrder, id: 'ord_2', code: 'CL000002' });
  const allOrders = await store.getAllOrders();
  check('double-tap idempotency (real store)', allOrders.length === 1 && o1.id === o2.id, `orders=${allOrders.length}`);

  // --- Leak scoping via the REAL store: A never sees B, deleted invisible ---
  await store.saveOrder({ ...baseOrder, id: 'ord_b', code: 'CL000003', idempotencyKey: 'k2', customerPhone: '9000000001' });
  await store.saveOrder({ ...baseOrder, id: 'ord_del', code: 'CL000004', idempotencyKey: 'k3', deleted: true });
  const forA = await store.getOrdersForPhone('9876543210');
  const forB = await store.getOrdersForPhone('9000000001');
  check('leak: A sees only own (real store)', forA.length === 1 && forA[0].id === 'ord_1', `A=${forA.length} order(s)`);
  check('leak: B sees only own (real store)', forB.length === 1 && forB[0].id === 'ord_b', `B=${forB.length} order(s)`);
  check('leak: deleted invisible (real store)', !forA.some((o) => o.id === 'ord_del'), 'soft-delete hidden');

  // --- Slot rules via the REAL isValidPickupSlot ---
  check('past slot today rejected', isValidPickupSlot('2026-12-06', '10 AM – 12 PM', '2026-12-06', 11 * 60) === false, '11 AM now, 10 AM slot');
  check('slot within 60min rejected', isValidPickupSlot('2026-12-06', '12 PM – 2 PM', '2026-12-06', 11 * 60 + 30) === false, '11:30 now, 12 PM slot');
  check('slot 60+min ahead ok', isValidPickupSlot('2026-12-06', '2 PM – 4 PM', '2026-12-06', 12 * 60) === true, '12 PM now, 2 PM slot');
  check('tomorrow any slot ok', isValidPickupSlot('2026-12-07', '10 AM – 12 PM', '2026-12-06', 19 * 60) === true, 'future date');
  check('past date rejected', isValidPickupSlot('2026-12-05', '2 PM – 4 PM', '2026-12-06', 0) === false, 'yesterday');
  check('invalid slot label rejected', isValidPickupSlot('2026-12-07', '9 AM – 10 AM', '2026-12-06', 0) === false, 'not a real window');
  check('slot beyond 4-day window rejected', isValidPickupSlot('2026-12-11', '10 AM – 12 PM', '2026-12-06', 0) === false, 'today+5');

  // --- Offer: cancelled orders never consume a first-3 slot (real function) ---
  const elig = (prior) => computeOfferEligibility(prior.map((o) => ({ deleted: false, offerExcluded: false, ...o })), '2026-12-06').eligible;
  check('2 live + 1 cancelled still eligible', elig([{ status: 'delivered' }, { status: 'cancelled' }, { status: 'new' }]) === true, 'live=2');
  check('3 live not eligible', elig([{ status: 'delivered' }, { status: 'delivered' }, { status: 'new' }]) === false, 'live=3');
  check('offerExcluded never counts', elig([{ status: 'delivered', offerExcluded: true }, { status: 'delivered' }, { status: 'delivered' }]) === true, 'live=2');

  // --- Server-side recompute: client price tampering ignored (real resolver) ---
  const shirtKey = basketKeyFor('wash-and-iron', null, 'Shirt', null);
  const resolved = resolveBasketLines(services, [{ key: shirtKey, qty: 2, price: 1, total: 1 }]);
  check('resolve ignores client price (real resolver)', !!resolved.lines && resolved.lines[0].price === 30 && resolved.lines[0].qty === 2, `price=${resolved.lines?.[0]?.price}`);

  // --- Idempotency key stability (real function) ---
  const raw = [{ key: shirtKey, qty: 2 }];
  const ka = makeIdempotencyKey('9876543210', raw, '2026-12-07', '10 AM – 12 PM');
  const kb = makeIdempotencyKey('9876543210', raw, '2026-12-07', '10 AM – 12 PM');
  check('idempotency key stable per basket+slot', ka === kb, ka);

  // --- LOW-1 + LOW-2 (DA fix lane 2026-12-06): terminal lines lock + no-op
  // same-status transition rejected. Full order walked through the real
  // guarded transitions, then attacked via updateOrder. ---
  const throwsErr = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };
  const fullOrder = {
    id: 'ord_lock', code: 'CLLOCK01', idempotencyKey: 'k-lock', customerPhone: '9876543210', customerName: 'Test',
    address: 'Jaipur', pin: '302001',
    lines: [{ key: 'wash-and-iron||Shirt|', serviceSlug: 'wash-and-iron', serviceName: 'Wash & Iron', itemName: 'Shirt', groupName: null, variantName: null, unit: 'piece', price: 30, xtraPrice: null, qty: 2, basePrice: 30, appliedPrice: 30, lineTotal: 60 }],
    regularTotal: 60, savingLabel: 'No saving applied', smallOrderFee: 30, estimatedTotal: 90,
    finalTotal: null, finalBillApproved: null, promoCode: null, offerFirst3: false, offerExcluded: false,
    pickupDate: '2026-12-07', pickupSlot: '10 AM – 12 PM', status: 'new',
    history: [{ status: 'new', at: new Date().toISOString() }], partnerId: null,
    paymentMethod: 'cash-on-delivery', createdAt: new Date().toISOString(),
  };
  let lockCur = await store.saveOrder(fullOrder);
  const step = async (o, to) => store.transitionOrderStatus(o.id, to, 'admin', { note: `Status -> ${to}`, expectedVersion: o.version });
  lockCur = await step(lockCur, 'confirmed');
  const dupErr = await throwsErr(() => store.transitionOrderStatus(lockCur.id, 'confirmed', 'admin', { note: 'Admin accepted — pickup scheduled' }));
  check('LOW-2: duplicate same-status transition blocked', dupErr !== null, dupErr?.message ?? 'SUCCEEDED — duplicate history appended');
  for (const s of ['picked-up', 'processing', 'ready', 'out-for-delivery', 'delivered']) lockCur = await step(lockCur, s);
  const linesErr = await throwsErr(() => store.updateOrder({ ...lockCur, lines: lockCur.lines.map((l) => ({ ...l, qty: 99, lineTotal: 2970 })) }));
  check('LOW-1: delivered order lines locked', linesErr !== null, linesErr?.message ?? 'SUCCEEDED — delivered lines rewritten');
  const sameLinesOk = await throwsErr(() => store.updateOrder({ ...lockCur }));
  check('LOW-1: delivered order unchanged update still allowed', sameLinesOk === null, sameLinesOk?.message ?? 'identical lines pass');

  // --- Protected routes (code presence) ---
  const files = ['src/app/account.tsx', 'src/app/my-orders.tsx', 'src/app/order/[id].tsx', 'src/app/admin.tsx', 'src/app/partner.tsx', 'src/app/review.tsx'];
  for (const f of files) {
    const txt = readFileSync(join(root, f), 'utf8');
    const guarded = txt.includes('useAuth') && (txt.includes('!session') || txt.includes("role !== 'admin'") || txt.includes("role !== 'partner'"));
    check(`protected route ${f}`, guarded, guarded ? 'auth guard present' : 'GUARD MISSING');
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (!ok) process.exit(1);
console.log('ORDER CHECK: ALL PASS');

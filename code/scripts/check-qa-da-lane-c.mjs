// Lane C (QA + Devil's Advocate) attack checks — 2026-12-06.
// Attacks the ADMIN UI code path exactly as src/app/admin.tsx calls it
// (store.transitionOrderStatus with expectedVersion, fixed reject note,
// saveFinalBill coupling, assignPartner via updateOrder), plus updateOrder
// bypass attempts and promo-validity enforcement. Same harness as
// check-sync-lane-b.mjs (real transpiled modules, AsyncStorage stubbed).
// A "DEFECT" line means the attack SUCCEEDED (guard missing). Exit 1 if
// any attack succeeds — defects are reported, not hidden.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'cl-lane-c-'));

function loadTs(relPath, outName, rewrites = {}) {
  const src = readFileSync(join(root, relPath), 'utf8');
  let out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  out = out.replace(/from\s+(['"])\.\/([A-Za-z0-9_-]+)\1/g, 'from $1./$2.mjs$1');
  for (const [from, to] of Object.entries(rewrites)) out = out.split(from).join(to);
  writeFileSync(join(tmp, outName), out);
}

let defects = 0;
let guards = 0;
const attack = (n, blocked, d) => {
  if (blocked) { guards++; console.log(`GUARD-HOLDS ${n} — ${d}`); }
  else { defects++; console.log(`DEFECT ${n} — ${d}`); }
};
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

  const storeMod = await import(pathToFileURL(join(tmp, 'store.mjs')).href);
  const pricing = await import(pathToFileURL(join(tmp, 'pricing.mjs')).href);
  // FIX LANE (2026-12-06): the admin UI now calls sync.ts actions, so the
  // attacks below exercise the sync path where the UI does (A5/A12).
  const sync = await import(pathToFileURL(join(tmp, 'sync.mjs')).href);
  const { store } = storeMod;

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
  const get = async (id) => (await store.getAllOrders('admin')).find((o) => o.id === id);
  // Exactly admin.tsx's transition() shape.
  const adminTransition = (order, to, note, opts) =>
    store.transitionOrderStatus(order.id, to, 'admin', { note, expectedVersion: order.version, ...(opts?.finalTotal !== undefined ? { finalTotal: opts.finalTotal } : {}) });

  // --- A1: delivered -> processing (invalid transition, admin path) --------
  {
    const o = await store.saveOrder(mkOrder('da1', 'da-k1'));
    let cur = await adminTransition(o, 'confirmed', 'Admin accepted — pickup scheduled');
    for (const s of ['picked-up', 'processing', 'ready', 'out-for-delivery', 'delivered']) cur = await adminTransition(cur, s, `Status -> ${s}`);
    const err = await throws(() => adminTransition(cur, 'processing', 'Status -> processing'));
    attack('A1 delivered->processing blocked', err !== null, err?.message ?? 'SUCCEEDED — order moved backwards');
  }

  // --- A2: double-tap accept WITH version (admin path) ----------------------
  {
    const o = await store.saveOrder(mkOrder('da2', 'da-k2'));
    const first = await adminTransition(o, 'confirmed', 'Admin accepted — pickup scheduled');
    const err = await throws(() => adminTransition(o, 'confirmed', 'Admin accepted — pickup scheduled'));
    attack('A2 double accept (stale version) blocked', err !== null, err?.message ?? `SUCCEEDED — version now ${(await get(o.id)).version}, first version ${first.version}`);
  }

  // --- A3: double accept WITHOUT version (legacy order, version undefined) --
  {
    const o = await store.saveOrder(mkOrder('da3', 'da-k3'));
    const noVer = { ...o }; delete noVer.version;
    await store.transitionOrderStatus(o.id, 'confirmed', 'admin', { note: 'Admin accepted — pickup scheduled' });
    const histBefore = (await get(o.id)).history.length;
    const err = await throws(() => store.transitionOrderStatus(o.id, 'confirmed', 'admin', { note: 'Admin accepted — pickup scheduled' }));
    const histAfter = (await get(o.id)).history.length;
    attack('A3 double accept (no version) blocked', err !== null, err?.message ?? `SUCCEEDED — duplicate history entries ${histBefore}->${histAfter} (same-status passes validateOrderUpdate)`);
  }

  // --- A4: reject after pickup (admin path) ---------------------------------
  {
    const o = await store.saveOrder(mkOrder('da4', 'da-k4'));
    let cur = await adminTransition(o, 'confirmed', 'Admin accepted — pickup scheduled');
    cur = await adminTransition(cur, 'picked-up', 'Status -> picked-up');
    const err = await throws(() => adminTransition(cur, 'cancelled', 'Admin rejected order'));
    attack('A4 reject after pickup blocked', err !== null, err?.message ?? 'SUCCEEDED — picked-up order cancelled');
  }

  // --- A5: reject from confirmed — RECLASSIFIED by coordinator decision
  // (fix lane 2026-12-06, per QA_DA_REPORT §6.5): confirmed->cancelled is
  // the legitimate pre-pickup CANCEL path and stays allowed at the store
  // layer; "reject" (sync.rejectOrder, the UI's Reject button) is new-only
  // and must block here. Assert BOTH halves of the decision.
  {
    const o = await store.saveOrder(mkOrder('da5', 'da-k5'));
    const cur = await adminTransition(o, 'confirmed', 'Admin accepted — pickup scheduled');
    const rejectErr = await throws(() => sync.rejectOrder(o.id, 'admin', 'too late', { expectedVersion: cur.version }));
    attack('A5 reject-after-accept blocked via sync.rejectOrder (UI path)', rejectErr !== null, rejectErr?.message ?? 'SUCCEEDED — rejectOrder allowed a confirmed order');
    const cancelErr = await throws(() => sync.cancelOrder(o.id, 'admin', { note: 'Cancelled before pickup', expectedVersion: cur.version }));
    attack('A5b cancel-before-pickup still allowed (documented decision)', cancelErr === null, cancelErr?.message ?? 'confirmed->cancelled works via cancelOrder, as decided');
  }

  // --- A6: final bill after delivered (admin path) --------------------------
  {
    const o = await store.saveOrder(mkOrder('da6', 'da-k6'));
    let cur = await adminTransition(o, 'confirmed', 'Admin accepted — pickup scheduled');
    for (const s of ['picked-up', 'processing', 'ready', 'out-for-delivery', 'delivered']) cur = await adminTransition(cur, s, `Status -> ${s}`);
    const err = await throws(() => adminTransition(cur, 'delivered', 'Final bill set to ₹999 — late', { finalTotal: 999 }));
    attack('A6 final bill after delivered blocked', err !== null, err?.message ?? 'SUCCEEDED — delivered money changed');
  }

  // --- A7: final bill while still new (admin path) --------------------------
  {
    const o = await store.saveOrder(mkOrder('da7', 'da-k7'));
    const err = await throws(() => adminTransition(o, 'new', 'Final bill set to ₹999 — early', { finalTotal: 999 }));
    attack('A7 final bill in new blocked', err !== null, err?.message ?? 'SUCCEEDED — bill set before accept');
  }

  // --- A8: money-lock bypass via updateOrder on delivered (finalTotal) ------
  {
    const o = await store.saveOrder(mkOrder('da8', 'da-k8'));
    let cur = await adminTransition(o, 'confirmed', 'Admin accepted — pickup scheduled');
    for (const s of ['picked-up', 'processing', 'ready', 'out-for-delivery', 'delivered']) cur = await adminTransition(cur, s, `Status -> ${s}`);
    const err = await throws(() => store.updateOrder({ ...cur, finalTotal: 1 }));
    attack('A8 updateOrder finalTotal edit on delivered blocked', err !== null, err?.message ?? 'SUCCEEDED — money lock bypassed');
  }

  // --- A9: money-lock bypass via updateOrder lines edit on delivered --------
  {
    const cur = await get('da8');
    const tampered = { ...cur, lines: cur.lines.map((l) => ({ ...l, qty: 99, lineTotal: 2970 })) };
    const err = await throws(() => store.updateOrder(tampered));
    attack('A9 updateOrder lines edit on delivered blocked', err !== null, err?.message ?? 'SUCCEEDED — delivered order lines rewritten (MONEY_FIELDS excludes lines)');
  }

  // --- A10: version conflict on transition ----------------------------------
  {
    const o = await store.saveOrder(mkOrder('da10', 'da-k10'));
    const err = await throws(() => store.transitionOrderStatus(o.id, 'confirmed', 'admin', { note: 'x', expectedVersion: 99 }));
    attack('A10 stale expectedVersion blocked', err !== null, err?.message ?? 'SUCCEEDED — version check missing');
  }

  // --- A11: assignPartner stale spread via updateOrder -----------------------
  {
    const o = await store.saveOrder(mkOrder('da11', 'da-k11'));
    const fresh = await adminTransition(o, 'confirmed', 'Admin accepted — pickup scheduled');
    const err = await throws(() => store.updateOrder({ ...o, partnerId: 'partner-1', history: [...o.history, { status: o.status, at: new Date().toISOString(), note: 'Assigned to partner-1' }] }));
    attack('A11 assignPartner with stale order object blocked', err !== null, err?.message ?? `SUCCEEDED — stale spread overwrote status back to ${(await get(o.id)).status} (fresh was ${fresh.status})`);
  }

  // --- A12: audit completeness for admin reject (MED-2 fix) -----------------
  // The UI now calls sync.rejectOrder with a required reason; assert the
  // reason lands in history + audit, and that an empty reason is refused.
  {
    const o = await store.saveOrder(mkOrder('da12', 'da-k12'));
    const emptyErr = await throws(() => sync.rejectOrder(o.id, 'admin', '   ', { expectedVersion: o.version }));
    attack('A12c reject with empty reason blocked', emptyErr !== null, emptyErr?.message ?? 'SUCCEEDED — blank reason accepted');
    await sync.rejectOrder(o.id, 'admin', 'Address outside service area', { expectedVersion: o.version });
    const audit = await store.getAudit();
    const entry = audit.find((a) => a.action === 'status_change' && a.detail.includes(o.code));
    const hasActor = entry?.actor === 'admin';
    const hasReason = /Rejected: Address outside service area/.test(entry?.detail ?? '');
    const hist = (await get(o.id)).history;
    const histReason = hist.some((h) => /Rejected: Address outside service area/.test(h.note ?? ''));
    attack('A12 reject audit carries the reason', hasReason && histReason, `audit="${entry?.detail}" actor=${entry?.actor} historyReason=${histReason}`);
    attack('A12b reject audit actor recorded', hasActor, `actor=${entry?.actor}`);
  }

  // --- A13: promo validity window enforcement --------------------------------
  {
    const expired = pricing.resolvePromoFromList('OLD10', [{ code: 'OLD10', pct: 10, active: true, validFrom: '2026-01-01', validTo: '2026-01-31' }]);
    attack('A13 expired promo (validTo past) rejected at booking', 'error' in expired, 'error' in expired ? expired.error : `SUCCEEDED — expired promo resolved ${JSON.stringify(expired.promo)} (validFrom/validTo ignored by resolver)`);
    const future = pricing.resolvePromoFromList('FUT10', [{ code: 'FUT10', pct: 10, active: true, validFrom: '2027-01-01' }]);
    attack('A13b not-yet-valid promo rejected at booking', 'error' in future, 'error' in future ? future.error : `SUCCEEDED — future promo resolved ${JSON.stringify(future.promo)}`);
  }

  // --- A14: customer round-trip via admin path (store only, no sync.ts) ------
  {
    const o = await store.saveOrder(mkOrder('da14', 'da-k14'));
    await adminTransition(o, 'confirmed', 'Admin accepted — pickup scheduled');
    const mine = await store.getOrdersForPhone(PHONE);
    const seen = mine.find((x) => x.id === o.id);
    attack('A14 admin accept visible to customer source', seen?.status === 'confirmed', `customer source status=${seen?.status}`);
  }

  // --- A15: cancelled order money edit ---------------------------------------
  {
    const cur = await get('da12');
    const err = await throws(() => store.updateOrder({ ...cur, regularTotal: 1 }));
    attack('A15 cancelled order money edit blocked', err !== null, err?.message ?? 'SUCCEEDED — cancelled money changed');
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nLANE C DA: ${guards} guards hold, ${defects} defects (attacks succeeded)`);
if (defects > 0) { console.log('LANE C DA CHECK: FAIL (defects found — see DEFECT lines)'); process.exit(1); }
console.log('LANE C DA CHECK: ALL PASS');

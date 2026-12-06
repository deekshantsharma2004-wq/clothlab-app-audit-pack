// Lane L2 fix checks — imports the REAL src/lib modules (H-05: no copied
// logic, no tautologies). The TS sources are transpiled with the project's
// own typescript package into a temp dir and imported from there, so these
// checks fail if the app code drifts.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'cl-l2-'));

function loadTs(relPath, outName) {
  const src = readFileSync(join(root, relPath), 'utf8');
  let out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  out = out.replace(/from\s+(['"])\.\/([A-Za-z0-9_-]+)\1/g, 'from $1./$2.mjs$1');
  writeFileSync(join(tmp, outName), out);
}

let ok = true;
const check = (name, cond, detail) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!cond) ok = false; };

try {
  for (const f of ['types', 'pricing', 'config', 'orders', 'slots', 'orderContract']) loadTs(`src/lib/${f}.ts`, `${f}.mjs`);
  const pricing = await import(pathToFileURL(join(tmp, 'pricing.mjs')).href);
  const orders = await import(pathToFileURL(join(tmp, 'orders.mjs')).href);
  const slots = await import(pathToFileURL(join(tmp, 'slots.mjs')).href);
  const contract = await import(pathToFileURL(join(tmp, 'orderContract.mjs')).href);
  const { calcBasket, resolvePromoFromList, pricingConfig } = pricing;
  const { clampQty, isValidPinFormat, makeIdempotencyKey, resolveBasketLines, computeOfferEligibility, estimateForOrder, basketKeyFor } = orders;
  const { isValidPickupSlot, maxPickupDateISO, estimatedDeliveryLabel } = slots;
  const { buildCreateOrderPayload } = contract;

  const catalogue = JSON.parse(readFileSync(join(root, 'src/data/catalogue.json'), 'utf8'));
  const services = catalogue.services.filter((s) => s.visible);

  const line = (price, xtraPrice, qty) => ({ key: 'k', serviceSlug: 's', serviceName: 'S', itemName: 'I', groupName: null, variantName: null, unit: 'per piece', price, xtraPrice, qty });

  // --- Pricing boundaries (real calcBasket) ---
  const at498 = calcBasket([line(498, 300, 1)]);
  const at499 = calcBasket([line(499, 300, 1)]);
  check('XtraSaver OFF at Rs 498', at498.xtraApplied === false && at498.estimatedTotal === 498, JSON.stringify(at498.estimatedTotal));
  check('XtraSaver ON at Rs 499', at499.xtraApplied === true && at499.winner === 'xtraSaver' && at499.estimatedTotal === 300, JSON.stringify(at499.estimatedTotal));
  const at197 = calcBasket([line(197, null, 1)]);
  const at198 = calcBasket([line(198, null, 1)]);
  check('Small-order fee Rs 30 at Rs 197', at197.smallOrderFee === 30 && at197.estimatedTotal === 227, JSON.stringify(at197.estimatedTotal));
  check('No small-order fee at Rs 198', at198.smallOrderFee === 0 && at198.estimatedTotal === 198, JSON.stringify(at198.estimatedTotal));
  const noStack = calcBasket([line(1000, 700, 1)], { isFirstThreeOrders: true });
  check('No stacking — offer (500) beats XtraSaver (300)', noStack.winner === 'offer' && noStack.estimatedTotal === 500, JSON.stringify(noStack.estimatedTotal));

  // --- H-18: FLAT50 cap config (default null = no cap; cap applies when set) ---
  check('FLAT50 cap default is null (no invented cap)', pricingConfig.flat50CapRupees === null, `cap=${pricingConfig.flat50CapRupees}`);
  const uncapped = calcBasket([line(2000, null, 1)], { isFirstThreeOrders: true });
  check('FLAT50 uncapped = 50% of Rs 2000', uncapped.offerSaving === 1000, `offerSaving=${uncapped.offerSaving}`);
  pricingConfig.flat50CapRupees = 100;
  const capped = calcBasket([line(2000, null, 1)], { isFirstThreeOrders: true });
  check('FLAT50 cap Rs 100 applies when configured', capped.offerSaving === 100, `offerSaving=${capped.offerSaving}`);
  pricingConfig.flat50CapRupees = null;

  // --- H-01 regression: displayed total (review) == saved total (booking) ---
  // Both paths now run: eligibility from history -> estimateForOrder(resolved lines).
  const prior3 = [
    { status: 'delivered', deleted: false, offerExcluded: false },
    { status: 'delivered', deleted: false, offerExcluded: false },
    { status: 'new', deleted: false, offerExcluded: false },
  ];
  const elig3 = computeOfferEligibility(prior3, '2026-12-06');
  check('H-01: 3 prior live orders -> NOT eligible (history wins, no toggle)', elig3.eligible === false, JSON.stringify(elig3));
  const basketLines = [line(1000, 900, 1)];
  const display3 = estimateForOrder(basketLines, elig3.eligible, null);
  const booking3 = estimateForOrder(basketLines, computeOfferEligibility(prior3, '2026-12-06').eligible, null);
  check('H-01: display total == booking total (not eligible)', display3.estimatedTotal === booking3.estimatedTotal && display3.winner !== 'offer', `display=${display3.estimatedTotal} booking=${booking3.estimatedTotal}`);
  const oldBugTotal = calcBasket(basketLines, { isFirstThreeOrders: true }).estimatedTotal;
  check('H-01: old toggle path would have shown a different (wrong) total', oldBugTotal !== booking3.estimatedTotal, `old=${oldBugTotal} saved=${booking3.estimatedTotal}`);
  const prior1 = [{ status: 'delivered', deleted: false, offerExcluded: false }, { status: 'cancelled', deleted: false, offerExcluded: false }];
  const elig1 = computeOfferEligibility(prior1, '2026-12-06');
  check('Cancelled order never consumes an offer slot', elig1.eligible === true, JSON.stringify(elig1));
  const display1 = estimateForOrder(basketLines, elig1.eligible, null);
  const booking1 = estimateForOrder(basketLines, computeOfferEligibility(prior1, '2026-12-06').eligible, null);
  check('H-01: display total == booking total (eligible, FLAT50 applied)', display1.estimatedTotal === booking1.estimatedTotal && booking1.winner === 'offer', `display=${display1.estimatedTotal} booking=${booking1.estimatedTotal}`);

  // --- M-03: quantity clamp ---
  check('clampQty(0) = 1', clampQty(0) === 1, `${clampQty(0)}`);
  check('clampQty(-5) = 1 (never negative)', clampQty(-5) === 1, `${clampQty(-5)}`);
  check('clampQty(150) = 99', clampQty(150) === 99, `${clampQty(150)}`);
  check('clampQty(3.7) = 3', clampQty(3.7) === 3, `${clampQty(3.7)}`);

  // --- H-10: promo re-validation from stored list ---
  const stored = [
    { code: 'SAVE10', pct: 10, active: true },
    { code: 'OLD20', pct: 20, active: false },
    { code: 'DUP15', pct: 15, active: true },
    { code: 'DUP15', pct: 15, active: true },
    { code: 'BADPCT', pct: 150, active: true },
  ];
  const okPromo = resolvePromoFromList('save10', stored);
  check('Promo resolves case-insensitively with STORED pct', 'promo' in okPromo && okPromo.promo.pct === 10, JSON.stringify(okPromo));
  check('Inactive promo rejected', 'error' in resolvePromoFromList('OLD20', stored), 'OLD20 inactive');
  check('Unknown promo rejected', 'error' in resolvePromoFromList('NOPE', stored), 'NOPE missing');
  check('Duplicate active promo code rejected (no first-match guess)', 'error' in resolvePromoFromList('DUP15', stored), 'DUP15 x2 active');
  check('Stored pct outside 1-90 rejected', 'error' in resolvePromoFromList('BADPCT', stored), 'BADPCT=150');

  // --- MED-1 (DA fix lane 2026-12-06): promo validity window enforced ---
  const TODAY = '2026-12-06';
  const dated = [
    { code: 'EXPIRED10', pct: 10, active: true, validFrom: '2026-01-01', validTo: '2026-01-31' },
    { code: 'FUTURE10', pct: 10, active: true, validFrom: '2027-01-01' },
    { code: 'LIVE10', pct: 10, active: true, validFrom: '2026-12-01', validTo: '2026-12-31' },
    { code: 'EDGE10', pct: 10, active: true, validFrom: '2026-12-06', validTo: '2026-12-06' },
    { code: 'NODATE10', pct: 10, active: true },
  ];
  check('MED-1: expired promo rejected', 'error' in resolvePromoFromList('EXPIRED10', dated, TODAY), 'validTo 2026-01-31 < today');
  check('MED-1: not-yet-started promo rejected', 'error' in resolvePromoFromList('FUTURE10', dated, TODAY), 'validFrom 2027-01-01 > today');
  const livePromo = resolvePromoFromList('LIVE10', dated, TODAY);
  check('MED-1: in-window promo resolves', 'promo' in livePromo && livePromo.promo.pct === 10, JSON.stringify(livePromo));
  const edgePromo = resolvePromoFromList('EDGE10', dated, TODAY);
  check('MED-1: window boundaries inclusive (from==to==today)', 'promo' in edgePromo, JSON.stringify(edgePromo));
  const noDatePromo = resolvePromoFromList('NODATE10', dated, TODAY);
  check('MED-1: promo without dates still resolves (unchanged)', 'promo' in noDatePromo, JSON.stringify(noDatePromo));

  // --- H-02: PIN format ---
  check('PIN 110001 valid', isValidPinFormat('110001') === true, '110001');
  check('PIN 123 invalid', isValidPinFormat('123') === false, '123');
  check('PIN empty invalid', isValidPinFormat('') === false, "''");
  check('PIN 11001a invalid', isValidPinFormat('11001a') === false, '11001a');
  check('PIN 1100011 (7 digits) invalid', isValidPinFormat('1100011') === false, '1100011');

  // --- M-05: slot max-date (4 days ahead) ---
  check('maxPickupDateISO = today + 4', maxPickupDateISO('2026-12-06') === '2026-12-10', maxPickupDateISO('2026-12-06'));
  check('Slot at today+4 valid', isValidPickupSlot('2026-12-10', '10 AM – 12 PM', '2026-12-06', 0) === true, '2026-12-10');
  check('Slot at today+5 rejected', isValidPickupSlot('2026-12-11', '10 AM – 12 PM', '2026-12-06', 0) === false, '2026-12-11');
  check('Past date rejected', isValidPickupSlot('2026-12-05', '2 PM – 4 PM', '2026-12-06', 0) === false, '2026-12-05');
  check('60-min lead enforced today', isValidPickupSlot('2026-12-06', '12 PM – 2 PM', '2026-12-06', 11 * 60 + 30) === false, '11:30 now, 12 PM slot');

  // --- L-01: delivery label shows the honest 24-48h range ---
  const label = estimatedDeliveryLabel({ dateISO: '2026-12-06', dateLabel: '', timeLabel: '10 AM – 12 PM', hour: 10 });
  check('Delivery label shows 24-48h range with both dates', label.includes('24–48 hours') && label.includes(' – '), label);

  // --- L-03: idempotency key stable per basket+slot ---
  const rawA = [{ key: 'a', qty: 2 }, { key: 'b', qty: 1 }];
  const rawB = [{ key: 'b', qty: 1 }, { key: 'a', qty: 2 }];
  const k1 = makeIdempotencyKey('9876543210', rawA, '2026-12-07', '10 AM – 12 PM');
  const k2 = makeIdempotencyKey('9876543210', rawB, '2026-12-07', '10 AM – 12 PM');
  const k3 = makeIdempotencyKey('9876543210', [{ key: 'a', qty: 3 }, { key: 'b', qty: 1 }], '2026-12-07', '10 AM – 12 PM');
  const k4 = makeIdempotencyKey('9876543210', rawA, '2026-12-07', '12 PM – 2 PM');
  check('Idempotency key stable (item order irrelevant)', k1 === k2, `${k1} vs ${k2}`);
  check('Idempotency key changes with qty', k1 !== k3, `${k1} vs ${k3}`);
  check('Idempotency key changes with slot', k1 !== k4, `${k1} vs ${k4}`);

  // --- H-04 + L-04: Carpet unit override, dedupe, catalogue price authority ---
  const carpetKey = basketKeyFor('household-cleaning', 'Floor & Table', 'Carpet', null);
  const carpet = resolveBasketLines(services, [{ key: carpetKey, qty: 10 }]);
  check('Carpet resolves per sq ft at Rs 55', !!carpet.lines && carpet.lines[0].unit === 'per sq ft' && carpet.lines[0].price === 55, JSON.stringify(carpet.lines?.[0]));
  const deduped = resolveBasketLines(services, [{ key: carpetKey, qty: 4 }, { key: carpetKey, qty: 6 }]);
  check('Duplicate keys merged into one line (qty summed)', !!deduped.lines && deduped.lines.length === 1 && deduped.lines[0].qty === 10, JSON.stringify(deduped.lines?.map((l) => l.qty)));
  const overQty = resolveBasketLines(services, [{ key: carpetKey, qty: 60 }, { key: carpetKey, qty: 50 }]);
  check('Merged qty over 99 rejected', !!overQty.error, overQty.error ?? 'no error');
  const shirtKey = basketKeyFor('wash-and-iron', null, 'Shirt', null);
  const shirt = resolveBasketLines(services, [{ key: shirtKey, qty: 1 }]);
  check('Resolver price comes from catalogue (Shirt Rs 30, client price ignored)', !!shirt.lines && shirt.lines[0].price === 30, JSON.stringify(shirt.lines?.[0]?.price));
  check('Unknown key rejected', !!resolveBasketLines(services, [{ key: 'nope', qty: 1 }]).error, 'unknown key');

  // --- C-03: order contract carries no prices/totals/status ---
  const built = buildCreateOrderPayload({
    idempotencyKey: k1, items: rawA, pickupDate: '2026-12-07', pickupSlot: '10 AM – 12 PM',
    address: 'Test address, Jaipur', pin: '302001', customerName: 'Test', promoCode: 'save10', paymentMethod: 'upi-on-delivery',
  });
  check('Contract payload builds', 'payload' in built, JSON.stringify(built));
  if ('payload' in built) {
    const keys = Object.keys(built.payload);
    const forbidden = keys.filter((k) => /price|total|status|saving|fee/i.test(k));
    check('Contract payload has NO price/total/status fields', forbidden.length === 0, `keys=${keys.join(',')}`);
    check('Contract promo is code-only, uppercased', built.payload.promo_code === 'SAVE10', built.payload.promo_code);
  }
  check('Contract rejects empty items', 'error' in buildCreateOrderPayload({ idempotencyKey: 'x', items: [], pickupDate: '2026-12-07', pickupSlot: '10 AM – 12 PM', address: 'a', pin: '302001', customerName: '', paymentMethod: 'cash-on-delivery' }), 'empty items');
  check('Contract rejects bad PIN', 'error' in buildCreateOrderPayload({ idempotencyKey: 'x', items: rawA, pickupDate: '2026-12-07', pickupSlot: '10 AM – 12 PM', address: 'a', pin: '123', customerName: '', paymentMethod: 'cash-on-delivery' }), 'pin 123');
  check('Contract rejects bad payment method', 'error' in buildCreateOrderPayload({ idempotencyKey: 'x', items: rawA, pickupDate: '2026-12-07', pickupSlot: '10 AM – 12 PM', address: 'a', pin: '302001', customerName: '', paymentMethod: 'card' }), 'card');

  // --- M-02: restampOfferFlags removed (flag set only when FLAT50 wins) ---
  check('restampOfferFlags no longer exists', orders.restampOfferFlags === undefined, 'removed');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (!ok) process.exit(1);
console.log('L2 FIX CHECK: ALL PASS');

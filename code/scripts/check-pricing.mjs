// Pricing checks against the REAL src/lib/pricing.ts (H-05: no copied logic,
// no tautologies). The TS source is transpiled with the project's own
// typescript package into a temp dir and imported from there.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'cl-pricing-'));

function loadTs(relPath, outName) {
  const src = readFileSync(join(root, relPath), 'utf8');
  let out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  out = out.replace(/from\s+(['"])\.\/([A-Za-z0-9_-]+)\1/g, 'from $1./$2.mjs$1');
  writeFileSync(join(tmp, outName), out);
}

let ok = true;
const check = (name, cond, detail) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!cond) ok = false; };

try {
  loadTs('src/lib/types.ts', 'types.mjs');
  loadTs('src/lib/pricing.ts', 'pricing.mjs');
  const { calcBasket, XTRA_THRESHOLD, SMALL_ORDER_THRESHOLD, SMALL_ORDER_FEE } = await import(pathToFileURL(join(tmp, 'pricing.mjs')).href);

  check('Thresholds are the locked values (499 / 198 / 30)', XTRA_THRESHOLD === 499 && SMALL_ORDER_THRESHOLD === 198 && SMALL_ORDER_FEE === 30, `${XTRA_THRESHOLD}/${SMALL_ORDER_THRESHOLD}/${SMALL_ORDER_FEE}`);

  const line = (price, xtraPrice, qty = 1) => ({ key: 'k', serviceSlug: 's', serviceName: 'S', itemName: 'I', groupName: null, variantName: null, unit: 'per piece', price, xtraPrice, qty });

  // XtraSaver boundary: 498 must NOT apply, 499 must apply.
  const at498 = calcBasket([line(498, 300)]);
  const at499 = calcBasket([line(499, 300)]);
  check('XtraSaver at Rs 498 OFF', at498.xtraApplied === false && at498.estimatedTotal === 498, JSON.stringify(at498.estimatedTotal));
  check('XtraSaver at Rs 499 ON', at499.xtraApplied === true && at499.estimatedTotal === 300, JSON.stringify(at499.estimatedTotal));

  // Small-order fee boundary: subtotal 197 -> fee 30; 198 -> no fee.
  const at197 = calcBasket([line(197, null)]);
  const at198 = calcBasket([line(198, null)]);
  check('Small fee at Rs 197', at197.smallOrderFee === 30 && at197.estimatedTotal === 227, JSON.stringify(at197.estimatedTotal));
  check('No small fee at Rs 198', at198.smallOrderFee === 0 && at198.estimatedTotal === 198, JSON.stringify(at198.estimatedTotal));

  // No stacking: both eligible -> only the better single saving.
  const both = calcBasket([line(1000, 700)], { isFirstThreeOrders: true }); // xtra saves 300, offer saves 500
  check('No stacking (offer wins)', both.winner === 'offer' && both.estimatedTotal === 500, JSON.stringify(both.estimatedTotal));
  const both2 = calcBasket([line(1000, 400)], { isFirstThreeOrders: true }); // xtra saves 600, offer saves 500
  check('No stacking (XtraSaver wins)', both2.winner === 'xtraSaver' && both2.estimatedTotal === 400, JSON.stringify(both2.estimatedTotal));

  // Promo: valid pct wins when strictly largest; tie loses to XtraSaver.
  const promoWin = calcBasket([line(1000, 900)], { promo: { code: 'X', pct: 20 } }); // xtra 100, promo 200
  check('Promo wins when largest', promoWin.winner === 'promo' && promoWin.estimatedTotal === 800, JSON.stringify(promoWin.estimatedTotal));
  const promoTie = calcBasket([line(1000, 800)], { promo: { code: 'X', pct: 20 } }); // both 200
  check('Promo tie loses to XtraSaver', promoTie.winner === 'xtraSaver' && promoTie.estimatedTotal === 800, JSON.stringify(promoTie.estimatedTotal));
  const promoBad = calcBasket([line(1000, null)], { promo: { code: 'X', pct: 150 } });
  check('Invalid promo pct rejected', promoBad.promoSaving === 0 && promoBad.estimatedTotal === 1000, JSON.stringify(promoBad.estimatedTotal));

  // Real catalogue spot-check (read from catalogue.json, asserted — not assumed).
  const seed = JSON.parse(readFileSync(join(root, 'src/data/catalogue.json'), 'utf8'));
  const wash = seed.services.find((s) => s.slug === 'wash-and-iron');
  const shirt = wash.items.find((i) => i.name === 'Shirt');
  check('Wash & Iron Shirt Rs 30 (xtra Rs 19)', shirt.price === 30 && shirt.xtraPrice === 19, `price=${shirt.price} xtra=${shirt.xtraPrice}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (!ok) process.exit(1);
console.log('PRICING CHECK: ALL PASS');

// Premium-round regression checks (Lane D HIGH defects, 2026-12-06).
// Static guards: booking must recompute from eligibility, partner pilot
// must be gated, partner list must be assigned-only, slot revalidated.
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) { pass += 1; console.log(`PASS ${name}${detail ? ' — ' + detail : ''}`); }
  else { fail += 1; console.log(`FAIL ${name}${detail ? ' — ' + detail : ''}`); }
};
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const review = read('src/app/review.tsx');
check('H1 booking recomputes via estimateForOrder', review.includes('estimateForOrder(resolved.lines, eligible'));
check('H1 order totals use finalTotals', review.includes('estimatedTotal: finalTotals.estimatedTotal') && review.includes('savingLabel: finalTotals.appliedSavingLabel'));
check('H1 client totals not saved directly', !review.includes('estimatedTotal: totals.estimatedTotal'));
check('M1 slot revalidated at booking', review.includes('isValidPickupSlot(slot.dateISO'));
check('M7 IST today at booking', review.includes('istDateISO(new Date())') && !review.includes("new Date().toISOString().slice(0, 10)"));

const partner = read('src/app/partner.tsx');
check('H2 partner pilot gated', partner.includes('pilotAdminEnabled ?') && partner.includes("from '../lib/config'"));
// H-13 (L4 fix round): partner list is scoped to the SIGNED-IN partner's
// identity (session.phone), not a hardcoded 'partner-1' filter. The pilot
// login still uses phone 'partner-1', so pilot assignment keeps working.
check('M9 partner assigned-only (session identity)', !partner.includes("o.status === 'confirmed' || o.status === 'ready'") && partner.includes('o.partnerId === session.phone') && !partner.includes("o.partnerId === 'partner-1'"));

const basket = read('src/app/basket.tsx');
check('M2 no double-saving rows', !basket.includes('First-3-orders saving') && !basket.includes('XtraSaver saving'));

const index = read('src/app/index.tsx');
check('H3 home reads admin toggles', index.includes('store.getSettings(DEFAULT_TOGGLES)') && index.includes('toggles.calculator') && index.includes('toggles.stainGuide'));

console.log(fail === 0 ? 'PREMIUM-FIXES CHECK: ALL PASS' : `PREMIUM-FIXES CHECK: ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);

// L4 grep-gate (2026-12-06 fix round): customer-surface files must never
// contain internal markers, unapproved legal promises, fake-live claims,
// a hardcoded WhatsApp number, or the banned ₹29 string in UI copy.
//
// Scope: L4-owned files FAIL the gate. Files owned by other lanes
// (login/otp = L1, basket/review = L2, lib/context = L3) are reported as
// OTHER-LANE warnings so the coordinator can route them — they do not fail
// this gate. Catalogue xtraPrice numeric values are founder/L2 territory
// and are NOT checked here; only the literal "₹29" string is banned.
import { readFileSync, existsSync } from 'node:fs';

const L4_FILES = [
  'src/app/_layout.tsx',
  'src/app/index.tsx',
  'src/app/timeline.tsx',
  'src/app/support.tsx',
  'src/app/legal.tsx',
  'src/app/account.tsx',
  'src/app/admin.tsx',
  'src/app/partner.tsx',
  'src/app/calculator.tsx',
  'src/app/stain-guide.tsx',
  'src/app/slots.tsx',
  'src/app/service/[slug].tsx',
  'src/components/ui.tsx',
  'src/components/settings.ts',
  'src/data/catalogue.json',
];

const OTHER_LANE_FILES = [
  'src/app/login.tsx',
  'src/app/otp.tsx',
  'src/app/basket.tsx',
  'src/app/review.tsx',
  'src/app/my-orders.tsx',
  'src/app/order/[id].tsx',
  'src/lib/config.ts',
  'src/lib/orders.ts',
  'src/lib/pricing.ts',
  'src/lib/slots.ts',
  'src/lib/store.ts',
  'src/lib/otp.ts',
  'src/context/AuthContext.tsx',
  'src/context/BasketContext.tsx',
];

const BANNED = [
  { name: 'internal marker DRAFT', re: /\bdraft\b/i },
  { name: 'internal marker TODO', re: /\bTODO\b/ },
  { name: 'test-mode banner copy', re: /Test mode/i },
  { name: 'damage multiple 10×', re: /10×/ },
  { name: 'damage multiple "10 times"', re: /10 times/i },
  { name: 'unapproved promise "fair value"', re: /fair value/i },
  { name: 'unapproved promise "free re-clean"', re: /free re-clean/i },
  { name: 'unapproved promise "re-clean free"', re: /re-clean free/i },
  { name: 'founder WhatsApp number', re: /6367532123/ },
  { name: 'hardcoded wa.me number', re: /wa\.me\/\d/ },
  { name: 'hardcoded mobile number in UI copy', re: /\b[6-9]\d{9}\b/ },
  { name: 'banned ₹29 string in UI copy', re: /₹29/ },
  { name: 'fake-live Google Play claim', re: /Google Play/ },
  { name: 'fake-live website deletion page', re: /Delete Account page/ },
  { name: 'fake-live booking note field', re: /add a note/i },
  { name: 'unapproved 48h/30-day grievance promise', re: /acknowledge every grievance within 48 hours/i },
];

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

let fail = 0;
let warn = 0;

for (const file of L4_FILES) {
  if (!existsSync(new URL('../' + file, import.meta.url))) {
    console.log(`FAIL missing L4 file ${file}`);
    fail += 1;
    continue;
  }
  const text = read(file);
  for (const { name, re } of BANNED) {
    if (re.test(text)) {
      console.log(`FAIL ${file} contains ${name}`);
      fail += 1;
    }
  }
}

for (const file of OTHER_LANE_FILES) {
  if (!existsSync(new URL('../' + file, import.meta.url))) continue;
  const text = read(file);
  for (const { name, re } of BANNED) {
    if (re.test(text)) {
      console.log(`OTHER-LANE ${file} contains ${name} (route to owning lane)`);
      warn += 1;
    }
  }
}

// Positive regression checks for L4 fixes.
const legal = read('src/app/legal.tsx');
if (!legal.includes('we will review your case')) { console.log('FAIL legal.tsx missing neutral damage wording'); fail += 1; }
const index = read('src/app/index.tsx');
if (!index.includes("href=\"/my-orders\"")) { console.log('FAIL index.tsx missing My Orders tracking link'); fail += 1; }
if (index.includes("href=\"/timeline\"")) { console.log('FAIL index.tsx still links fake timeline tracking'); fail += 1; }
const account = read('src/app/account.tsx');
if (!account.includes('exportMyDataFile')) { console.log('FAIL account.tsx does not call exportMyDataFile'); fail += 1; }
if (!account.includes("href=\"/legal\"")) { console.log('FAIL account.tsx missing Legal link'); fail += 1; }

console.log(
  fail === 0
    ? `L4 GREP-GATE: ALL PASS (${warn} other-lane warning${warn === 1 ? '' : 's'})`
    : `L4 GREP-GATE: ${fail} FAIL (${warn} other-lane warnings)`,
);
process.exit(fail === 0 ? 0 : 1);

// Regression checks for Guardian fix round 2026-12-06:
// HIGH-1 basket key collision, HIGH-2 admin pilot gate, LOW-1 IST slots,
// MED-1 leak-test harness presence. Catalogue counts must stay 155.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const seed = JSON.parse(readFileSync(join(root, 'src/data/catalogue.json'), 'utf8'));

let ok = true;
const check = (n, c, d) => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} — ${d}`); if (!c) ok = false; };

// --- HIGH-1: key = slug|group|item|variant must be unique for all entries ---
const keyFor = (slug, group, name, variant) => `${slug}|${group ?? ''}|${name}|${variant ?? ''}`;
const keys = [];
const priceByKey = new Map();
for (const s of seed.services) {
  for (const item of s.items) {
    if (!item.variants.length) {
      const k = keyFor(s.slug, item.group, item.name, null);
      keys.push(k); priceByKey.set(k, item.price);
    } else {
      for (const v of item.variants) {
        const k = keyFor(s.slug, item.group, item.name, v.name);
        keys.push(k); priceByKey.set(k, v.price);
      }
    }
  }
}
check('HIGH-1 priced entries total 238', keys.length === 238, `entries=${keys.length}`);
check('HIGH-1 basket keys unique 238/238', new Set(keys).size === 238, `unique=${new Set(keys).size}`);
// Grouped Dry Cleaning: same name, different groups must keep distinct prices.
const kidsTee = priceByKey.get(keyFor('dry-cleaning', 'Kids', 'T-shirt', null));
const womenTee = priceByKey.get(keyFor('dry-cleaning', 'Women', 'T-shirt', null));
check('HIGH-1 grouped prices distinct (Kids T-shirt 90 vs Women 100)', kidsTee === 90 && womenTee === 100, `kids=${kidsTee} women=${womenTee}`);
// Code parity: UI + resolver both use the shared basketKeyFor helper.
const ui = readFileSync(join(root, 'src/app/service/[slug].tsx'), 'utf8');
const resolver = readFileSync(join(root, 'src/lib/orders.ts'), 'utf8');
check('HIGH-1 UI uses basketKeyFor', ui.includes('basketKeyFor(service.slug, item.group, item.name, variantName)'), 'service/[slug].tsx');
check('HIGH-1 resolver uses basketKeyFor', resolver.includes('basketKeyFor(sv.slug, item.group, item.name'), 'orders.ts resolveBasketLines');
check('HIGH-1 old colliding key gone', !ui.includes('${service.slug}|${item.name}|') && !resolver.includes('${sv.slug}|${item.name}|'), 'no slug|name|variant keys left');

// --- HIGH-2: pilot admin gated OFF by default ---
const config = readFileSync(join(root, 'src/lib/config.ts'), 'utf8');
const admin = readFileSync(join(root, 'src/app/admin.tsx'), 'utf8');
check('HIGH-2 pilotAdminEnabled requires __DEV__ + flag + non-production',
  config.includes('__DEV__ === true') && config.includes("EXPO_PUBLIC_PILOT_ADMIN === '1'") && config.includes("EXPO_PUBLIC_ENV !== 'production'"),
  'config.ts gate');
check('HIGH-2 admin button rendered only when gate on', admin.includes('{pilotAdminEnabled ? (') && admin.includes('Continue as Admin (Pilot)'), 'admin.tsx conditional');
check('HIGH-2 env example defaults pilot admin OFF', readFileSync(join(root, '.env.example'), 'utf8').includes('EXPO_PUBLIC_PILOT_ADMIN=\n'), '.env.example blank');

// --- LOW-1: IST slot dates (no UTC toISOString date rollover) ---
const slots = readFileSync(join(root, 'src/lib/slots.ts'), 'utf8');
check('LOW-1 slots use Asia/Kolkata', slots.includes("TIME_ZONE = 'Asia/Kolkata'") && !slots.includes('toISOString().slice(0, 10)'), 'slots.ts IST, no UTC slice');
// Behaviour: 2026-12-06T19:30Z = 2026-12-07 01:00 IST -> IST date is 12-07 (UTC would say 12-06).
const istFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const edge = istFmt.format(new Date('2026-12-06T19:30:00Z'));
check('LOW-1 early-morning IST date correct', edge === '2026-12-07', `2026-12-06T19:30Z -> IST ${edge}`);
const istTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const t = istTime.format(new Date('2026-12-06T04:00:00Z')); // 09:30 IST
check('LOW-1 IST minutes correct (09:30)', t === '09:30', `04:00Z -> IST ${t}`);

// --- MED-1: leak-test harness exists and refuses unconfigured ---
check('MED-1 scripts/leak-test.mjs exists', existsSync(join(root, 'scripts/leak-test.mjs')), 'harness present');
const leak = readFileSync(join(root, 'scripts/leak-test.mjs'), 'utf8');
check('MED-1 leak harness refuses without env (exit 2, plan-only)', leak.includes('NOT RUN') && leak.includes('process.exit(2)'), 'no overclaim');

if (!ok) process.exit(1);
console.log('BASKET-KEY/GATE CHECK: ALL PASS');

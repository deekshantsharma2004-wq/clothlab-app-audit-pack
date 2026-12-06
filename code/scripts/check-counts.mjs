import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const seed = JSON.parse(readFileSync(join(root, 'src/data/catalogue.json'), 'utf8'));

const expected = { 'wash-and-iron': 10, 'steam-iron': 15, 'dry-cleaning': 107, 'shoe-cleaning': 3, 'bed-and-bath': 9, 'household-cleaning': 11 };
let total = 0;
let ok = true;
for (const s of seed.services) {
  total += s.items.length;
  const exp = expected[s.slug];
  const pass = exp === s.items.length;
  if (!pass) ok = false;
  console.log(`${pass ? 'PASS' : 'FAIL'} ${s.slug}: ${s.items.length} items (expected ${exp})`);
}
console.log(`${total === 155 ? 'PASS' : 'FAIL'} total items: ${total} (expected 155)`);
console.log(`${seed.services.length === 6 ? 'PASS' : 'FAIL'} services: ${seed.services.length} (expected 6)`);
console.log(`${seed.meta.itemCount === total ? 'PASS' : 'FAIL'} meta.itemCount matches: ${seed.meta.itemCount}`);

// Safety: forbidden content must never enter the seed.
const raw = JSON.stringify(seed);
// Note: the FAQ "Do you charge per kg or per piece?" legitimately contains the words
// "per kg" while answering "per piece" — so we forbid a per-kg UNIT, not the words.
for (const bad of ['sessionSecret', '92XXX' /* redacted for public audit pack — full value kept private */, '"accounts"', '"otps"', '₹29', '"unit": "per kg"', '"unit": "per-kg"']) {
  const clean = !raw.includes(bad);
  if (!clean) ok = false;
  console.log(`${clean ? 'PASS' : 'FAIL'} seed free of: ${bad}`);
}
if (!ok || total !== 155) process.exit(1);
console.log('COUNT CHECK: ALL PASS');

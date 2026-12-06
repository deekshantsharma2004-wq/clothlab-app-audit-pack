import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let ok = true;
const check = (name, cond, detail) => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} — ${detail}`);
  if (!cond) ok = false;
};

// --- app.json parses (JSON validity) ---
let app;
try {
  app = JSON.parse(read('app.json'));
  check('app.json is valid JSON', true, 'parsed OK');
} catch (e) {
  check('app.json is valid JSON', false, String(e.message || e));
  process.exit(1);
}
const expo = app.expo || {};
const android = expo.android || {};
const ios = expo.ios || {};
const extra = expo.extra || {};

// --- H-16: blockedPermissions present (all five, full names) ---
const requiredBlocked = [
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.DUMP',
  'android.permission.VIBRATE',
];
const blocked = Array.isArray(android.blockedPermissions) ? android.blockedPermissions : [];
for (const perm of requiredBlocked) {
  check(`blockedPermissions includes ${perm}`, blocked.includes(perm), blocked.join(', ') || '(empty)');
}

// --- H-16: PERMISSIONS.md matches app.json exactly ---
const permsDoc = read('store/PERMISSIONS.md');
for (const perm of requiredBlocked) {
  check(`PERMISSIONS.md lists ${perm}`, permsDoc.includes(perm), 'must mirror app.json');
}
check('PERMISSIONS.md states INTERNET only allowed', /INTERNET/.test(permsDoc), 'INTERNET mention present');

// --- L-09: versionCode + buildNumber present ---
check('android.versionCode present (1)', android.versionCode === 1, `versionCode=${JSON.stringify(android.versionCode)}`);
check('ios.buildNumber present ("1")', ios.buildNumber === '1', `buildNumber=${JSON.stringify(ios.buildNumber)}`);

// --- M-19: supportsTablet false (phone-first, no iPad plan) ---
check('ios.supportsTablet is false', ios.supportsTablet === false, `supportsTablet=${JSON.stringify(ios.supportsTablet)}`);

// --- M-16: package name unchanged ---
check('android.package is in.clothlab.app', android.package === 'in.clothlab.app', `package=${android.package}`);
check('ios.bundleIdentifier is in.clothlab.app', ios.bundleIdentifier === 'in.clothlab.app', `bundleIdentifier=${ios.bundleIdentifier}`);

// --- C-06: privacy/deletion URLs config-driven + marked NOT LIVE ---
check('extra.privacyPolicyUrl set', extra.privacyPolicyUrl === 'https://clothlab.in/privacy-policy', `privacyPolicyUrl=${extra.privacyPolicyUrl}`);
check('extra.accountDeletionUrl set', extra.accountDeletionUrl === 'https://clothlab.in/account-deletion', `accountDeletionUrl=${extra.accountDeletionUrl}`);
check('extra.privacyPolicyUrlStatus marked NOT LIVE', typeof extra.privacyPolicyUrlStatus === 'string' && extra.privacyPolicyUrlStatus.includes('NOT LIVE'), `status=${extra.privacyPolicyUrlStatus}`);
check('extra.accountDeletionUrlStatus marked NOT LIVE', typeof extra.accountDeletionUrlStatus === 'string' && extra.accountDeletionUrlStatus.includes('NOT LIVE'), `status=${extra.accountDeletionUrlStatus}`);

const storeFiles = readdirSync(join(root, 'store')).filter((f) => f.endsWith('.md'));
const storeText = {};
for (const f of storeFiles) storeText[f] = read(`store/${f}`);
for (const f of ['LISTING_COPY.md', 'PLAY_DATA_SAFETY.md', 'APPLE_PRIVACY_LABELS.md', 'BUILD_AND_SIGNING.md', 'REVIEWER_DEMO_ACCOUNT.md', 'LEGAL_DRAFTS.md', 'README.md']) {
  check(`${f} marks privacy URL NOT LIVE / BLOCKED`, /NOT LIVE/.test(storeText[f]) && /BLOCKED until clothlab\.in live/.test(storeText[f]), 'must state BLOCKED until clothlab.in live');
}

// --- M-21: no "collected: email" claim; session/audit/CSV rows present ---
const play = storeText['PLAY_DATA_SAFETY.md'];
const emailCollectedRow = play.split('\n').some((line) => /email/i.test(line) && line.includes('|') && /\|\s*Yes\b/i.test(line));
check('PLAY_DATA_SAFETY has no Email collected=Yes row', !emailCollectedRow, 'email is never collected in-app');
check('PLAY_DATA_SAFETY states email not collected in-app', /email address \(never collected in-app\)|never collected in-app/i.test(play), 'explicit not-collected note');
check('PLAY_DATA_SAFETY includes session token row', /Session token/i.test(play), 'session token declared');
check('PLAY_DATA_SAFETY includes audit log row', /audit log/i.test(play), 'audit log declared');
check('PLAY_DATA_SAFETY includes admin CSV export row', /CSV export/i.test(play), 'CSV export declared');

const apple = storeText['APPLE_PRIVACY_LABELS.md'];
const appleEmailCollected = apple.split('\n').some((line) => /^\|\s*Contact Info\s*\|\s*Email/i.test(line));
check('APPLE_PRIVACY_LABELS has no Email collected row', !appleEmailCollected, 'email must not appear as collected data');
check('APPLE_PRIVACY_LABELS includes session token', /Session token/i.test(apple), 'session token declared');
check('APPLE_PRIVACY_LABELS includes audit log', /audit log/i.test(apple), 'audit log declared');

// --- M-20: XtraSaver best-saving wording; old overstated sentence gone ---
const listing = storeText['LISTING_COPY.md'];
check('LISTING_COPY XtraSaver has "whichever saves you more"', listing.includes('whichever saves you more'), 'best-saving-wins truth');
check('LISTING_COPY XtraSaver has "best saving" wording', /best saving/i.test(listing), 'single best saving applied');
check('LISTING_COPY has no invented FLAT 50% cap amount', !/FLAT 50%[^.\n]*up to ₹\d/i.test(listing) && !/cap of ₹\d/i.test(listing), 'no invented cap');
check('LISTING_COPY old overstated XtraSaver sentence removed', !listing.includes('XtraSaver is applied automatically on orders of ₹499 and above.'), 'old sentence must be gone');

// --- No fake rating/review/download claims anywhere in store pack ---
// Negation sentences ("No ratings...", "No fake ratings...") are allowed;
// numeric star/rating/download claims are not.
const allStore = Object.values(storeText).join('\n');
check('store pack has no star glyph claim', !allStore.includes('★'), 'no ★ anywhere');
check('store pack has no numeric star rating claim', !/\b\d(\.\d)?\s*[- ]?stars?\b/i.test(allStore), 'no "4.9 stars" style claim');
check('store pack has no download-count claim', !/\b\d[\d,]*\+?\s*(downloads|users|customers served)\b/i.test(allStore.replace(/No ratings, reviews, download counts[^\n]*/g, '')), 'no invented counts');
check('store pack has no "Most Popular" claim', !/most popular/i.test(allStore), 'banned without sales data');

// --- L-08: official sources only (no third-party blog spec citations) ---
const bannedBlogs = ['primetestlab.com', 'playaudit.app', 'appcolors.net'];
for (const b of bannedBlogs) {
  check(`store pack free of third-party blog ${b}`, !allStore.includes(b), 'official Play/Apple docs only');
}
check('LISTING_COPY cites official Play preview assets', listing.includes('https://support.google.com/googleplay/android-developer/answer/9866151?hl=en-GB'), 'official URL present');
check('LISTING_COPY cites official Apple screenshot specs', listing.includes('https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications/'), 'official URL present');

// --- Locked truth: WhatsApp number never in docs ---
// Number assembled from fragments so the full value never appears in this file.
const bannedNumber = ['6367', '532123'].join('');
check('store pack has no WhatsApp number digits', !allStore.includes(bannedNumber) && !/wa\.me\/\d/.test(allStore), 'number must never appear');

// --- M-22: privacy route documented as code shows (Support -> Legal today) ---
check('PLAY_DATA_SAFETY documents Support → Legal route', /Support → Legal/.test(play), 'current code route');
check('LISTING_COPY documents Support → Legal route', /Support → Legal/.test(listing), 'current code route');

if (!ok) process.exit(1);
console.log('FIX-L5 CHECK: ALL PASS');

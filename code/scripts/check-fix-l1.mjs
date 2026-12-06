// Lane L1 fix checks (audit C-01, C-04, C-05, M-09, M-15, L-02, H-23-part).
// Imports the REAL modules the app runs (src/lib/securityCore.ts,
// src/lib/smsProvider.ts) — no copied logic (audit H-05). Node crypto
// stands in for expo-crypto with the same algorithms (CSPRNG bytes +
// SHA-256). Screens/AuthContext cannot load in Node (native modules), so
// they are pinned by static invariant checks on the real files.
// Run: node scripts/check-fix-l1.mjs  (exit 0 = PASS, 1 = FAIL)

import http from 'node:http';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import {
  createOtpEngine, codeFromBytes, tokenFromBytes, normPhone, isValidIndianMobile,
  isSessionExpired, partitionSessions, canMintLocalSession,
  parseJwtClaims, isServerTokenShape,
  OTP_EXPIRY_MS, OTP_LOCKOUT_MS,
} from '../src/lib/securityCore.ts';
import { createSmsProvider } from '../src/lib/smsProvider.ts';

let ok = true;
const check = (n, c, d) => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} — ${d}`); if (!c) ok = false; };

async function generateCode() {
  for (let i = 0; i < 16; i++) {
    const code = codeFromBytes(randomBytes(3));
    if (code) return code;
  }
  throw new Error('no code');
}
const hashCode = async (phone, code) => createHash('sha256').update(`otp:${phone}:${code}`).digest('hex');

const t0 = 1_700_000_000_000;
const PHONE = '9876543210';

// --- C-01: fail-closed mode matrix -----------------------------------------
{
  const prod = createOtpEngine({ generateCode, hashCode, allowTestMode: false, hasSmsProvider: false });
  check('C-01 prod/no-provider mode is unavailable', prod.mode() === 'unavailable', `mode=${prod.mode()}`);
  const r = await prod.requestOtp(PHONE, t0);
  check('C-01 prod/no-provider login refused, no testCode', r.ok === false && r.testCode === undefined && /not available/i.test(r.error ?? ''), `error="${r.error}"`);
}
{
  const pilot = createOtpEngine({ generateCode, hashCode, allowTestMode: true, hasSmsProvider: false });
  check('C-01 dev-pilot mode is test', pilot.mode() === 'test', `mode=${pilot.mode()}`);
  const r = await pilot.requestOtp(PHONE, t0);
  check('C-01 test mode returns 6-digit testCode', r.ok === true && /^\d{6}$/.test(r.testCode ?? ''), `testCode=${r.testCode}`);
}
{
  const sent = [];
  const sms = createOtpEngine({
    generateCode, hashCode, allowTestMode: true, hasSmsProvider: true,
    sendSms: async (phone, code) => { sent.push({ phone, code }); return { ok: true }; },
  });
  check('C-05 provider configured -> sms mode wins over test', sms.mode() === 'sms', `mode=${sms.mode()}`);
  const r = await sms.requestOtp(PHONE, t0);
  check('C-05 sms mode never returns testCode to caller', r.ok === true && r.testCode === undefined, `testCode=${r.testCode}`);
  check('C-05 sms adapter received phone+code', sent.length === 1 && sent[0].phone === PHONE && /^\d{6}$/.test(sent[0].code), `sent=${JSON.stringify(sent)}`);
  const v = await sms.verifyOtp(PHONE, sent[0].code, t0 + 1000);
  check('C-05 code sent via adapter verifies', v.ok === true, `verify=${v.ok}`);
}
{
  const failing = createOtpEngine({
    generateCode, hashCode, allowTestMode: false, hasSmsProvider: true,
    sendSms: async () => ({ ok: false, error: 'provider down' }),
  });
  const r = await failing.requestOtp(PHONE, t0);
  check('C-05 provider failure refuses request (no fake send)', r.ok === false && r.error === 'provider down', `error="${r.error}"`);
  const v = await failing.verifyOtp(PHONE, '123456', t0 + 1000);
  check('C-05 failed send leaves no verifiable record', v.ok === false, `verify error="${v.error}"`);
}

// --- OTP lifecycle ----------------------------------------------------------
{
  const e = createOtpEngine({ generateCode, hashCode, allowTestMode: true, hasSmsProvider: false });
  check('invalid phone refused', (await e.requestOtp('12345', t0)).ok === false, 'short number');
  check('normPhone strips +91', normPhone('+91 98765 43210') === PHONE, normPhone('+91 98765 43210'));
  check('isValidIndianMobile range', isValidIndianMobile('6876543210') === true && isValidIndianMobile('5876543210') === false, '6-9 start only');

  const r1 = await e.requestOtp(PHONE, t0);
  const cool = await e.requestOtp(PHONE, t0 + 5000);
  check('30s resend cooldown blocks', cool.ok === false && cool.retryAfterSec === 25, `retryAfterSec=${cool.retryAfterSec}`);

  const wrong = r1.testCode === '000000' ? '111111' : '000000';
  const w1 = await e.verifyOtp(PHONE, wrong, t0 + 1000);
  check('wrong code counts attempt (4 left)', w1.ok === false && w1.attemptsLeft === 4, `left=${w1.attemptsLeft}`);
  const good = await e.verifyOtp(PHONE, r1.testCode, t0 + 2000);
  check('correct code verifies', good.ok === true, `ok=${good.ok}`);
  const reuse = await e.verifyOtp(PHONE, r1.testCode, t0 + 3000);
  check('code is single-use', reuse.ok === false, `error="${reuse.error}"`);
}

// --- M-09: resend must NOT reset attempts; lockout --------------------------
{
  const e = createOtpEngine({ generateCode, hashCode, allowTestMode: true, hasSmsProvider: false });
  const r1 = await e.requestOtp(PHONE, t0);
  const wrong1 = r1.testCode === '000000' ? '111111' : '000000';
  for (let i = 0; i < 4; i++) await e.verifyOtp(PHONE, wrong1, t0 + 1000 + i);
  const r2 = await e.requestOtp(PHONE, t0 + 31000); // resend after cooldown
  check('M-09 resend after 4 wrong attempts still sends', r2.ok === true, `ok=${r2.ok}`);
  const wrong2 = r2.testCode === '000000' ? '111111' : '000000';
  const w5 = await e.verifyOtp(PHONE, wrong2, t0 + 32000);
  check('M-09 5th wrong attempt locks (resend did not reset)', w5.ok === false && w5.attemptsLeft === 0, `left=${w5.attemptsLeft}`);
  const during = await e.requestOtp(PHONE, t0 + 33000);
  check('M-09 request refused during lockout', during.ok === false && during.retryAfterSec > 0, `retryAfterSec=${during.retryAfterSec}`);
  const after = await e.requestOtp(PHONE, t0 + 32000 + OTP_LOCKOUT_MS + 1);
  check('M-09 request allowed after lockout served', after.ok === true, `ok=${after.ok}`);
}

// --- L-02: strict expiry ----------------------------------------------------
{
  const e = createOtpEngine({ generateCode, hashCode, allowTestMode: true, hasSmsProvider: false });
  const r = await e.requestOtp(PHONE, t0);
  const justBefore = await e.verifyOtp(PHONE, r.testCode, t0 + OTP_EXPIRY_MS - 1);
  check('L-02 code valid 1ms before expiry', justBefore.ok === true, `ok=${justBefore.ok}`);
  const r2 = await e.requestOtp(PHONE, t0 + OTP_EXPIRY_MS + 31000);
  const atExact = await e.verifyOtp(PHONE, r2.testCode, t0 + OTP_EXPIRY_MS + 31000 + OTP_EXPIRY_MS);
  check('L-02 code invalid AT exact expiry instant', atExact.ok === false && /expired/i.test(atExact.error ?? ''), `error="${atExact.error}"`);
}

// --- Hourly send cap --------------------------------------------------------
{
  const e = createOtpEngine({ generateCode, hashCode, allowTestMode: true, hasSmsProvider: false });
  let allOk = true;
  for (let i = 0; i < 5; i++) allOk = (await e.requestOtp(PHONE, t0 + i * 31000)).ok && allOk;
  const sixth = await e.requestOtp(PHONE, t0 + 5 * 31000);
  check('hourly cap: 5 sends ok, 6th refused', allOk === true && sixth.ok === false, `6th error="${sixth.error}"`);
}

// --- CSPRNG code/token derivation -------------------------------------------
{
  check('codeFromBytes zero bytes -> 100000', codeFromBytes(new Uint8Array([0, 0, 0])) === '100000', codeFromBytes(new Uint8Array([0, 0, 0])));
  check('codeFromBytes max accepted -> 999999', codeFromBytes(new Uint8Array([0xF7, 0x31, 0x3F])) === '999999', codeFromBytes(new Uint8Array([0xF7, 0x31, 0x3F])));
  check('codeFromBytes rejection zone -> null', codeFromBytes(new Uint8Array([0xFF, 0xFF, 0xFF])) === null, 'retry with fresh bytes');
  let inRange = true;
  for (let i = 0; i < 2000; i++) {
    const c = codeFromBytes(randomBytes(3));
    if (c !== null && !/^[1-9]\d{5}$/.test(c)) inRange = false;
  }
  check('codeFromBytes always 100000-999999', inRange === true, '2000 samples');
  check('tokenFromBytes 24 bytes -> 48 hex chars', /^[0-9a-f]{48}$/.test(tokenFromBytes(randomBytes(24))), tokenFromBytes(randomBytes(24)).length + ' chars');
}

// --- C-04 / M-09: session helpers -------------------------------------------
{
  check('session expired AT expiry instant (strict)', isSessionExpired({ expiresAt: 1000 }, 1000) === true && isSessionExpired({ expiresAt: 1000 }, 999) === false, 'now >= expiresAt');
  const { valid, expired } = partitionSessions(
    [{ expiresAt: 500, token: 'a' }, { expiresAt: 1500, token: 'b' }, { expiresAt: 1000, token: 'c' }], 1000);
  check('partitionSessions splits valid/expired', valid.length === 1 && valid[0].token === 'b' && expired.length === 2, `valid=${valid.length} expired=${expired.length}`);
  check('C-04 customer local session always mintable', canMintLocalSession('customer', false) === true, 'customer');
  check('C-04 admin local mint refused outside pilot', canMintLocalSession('admin', false) === false, 'admin, pilot off');
  check('C-04 partner local mint refused outside pilot', canMintLocalSession('partner', false) === false, 'partner, pilot off');
  check('C-04 admin local mint allowed in dev pilot only', canMintLocalSession('admin', true) === true, 'admin, pilot on');

  const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jwt = `${b64u({ alg: 'HS256' })}.${b64u({ exp: Math.floor(t0 / 1000) + 3600, role: 'admin' })}.sig`;
  check('JWT shape: future exp accepted as shape', isServerTokenShape(jwt, t0) === true, 'shape only, signature is server-side');
  check('JWT claims parsed (role)', parseJwtClaims(jwt)?.role === 'admin', `role=${parseJwtClaims(jwt)?.role}`);
  const deadJwt = `${b64u({ alg: 'HS256' })}.${b64u({ exp: Math.floor(t0 / 1000) - 10 })}.sig`;
  check('JWT shape: expired exp rejected', isServerTokenShape(deadJwt, t0) === false, 'expired');
  check('JWT shape: local sess_ token rejected', isServerTokenShape('sess_deadbeef', t0) === false, 'not a JWT');
  check('JWT shape: garbage rejected', isServerTokenShape('not.a.jwt!!!', t0) === false && parseJwtClaims('') === null, 'garbage');
}

// --- C-05: real smsProvider adapter -----------------------------------------
{
  const unconfigured = createSmsProvider('');
  check('C-05 unconfigured provider reports not configured', unconfigured.isConfigured() === false, 'empty URL');
  const r = await unconfigured.sendOtp(PHONE, '123456');
  check('C-05 unconfigured provider fails closed (no fake send)', r.ok === false, `error="${r.error}"`);

  const seen = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { seen.push({ method: req.method, body }); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}'); });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const p = createSmsProvider(`http://127.0.0.1:${server.address().port}/otp`);
    check('C-05 configured provider reports configured', p.isConfigured() === true, 'stub URL');
    const sent = await p.sendOtp(PHONE, '482916');
    const parsed = JSON.parse(seen[0]?.body ?? '{}');
    check('C-05 adapter POSTs {phone, code} JSON to server endpoint', sent.ok === true && seen[0]?.method === 'POST' && parsed.phone === PHONE && parsed.code === '482916', `body=${seen[0]?.body}`);
  } finally { server.close(); }
}

// --- Static invariants on real app files (native modules can't load here) ---
{
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf-8');
  const login = read('../src/app/login.tsx');
  const otpScreen = read('../src/app/otp.tsx');
  const auth = read('../src/context/AuthContext.tsx');
  const otpLib = read('../src/lib/otp.ts');
  const core = read('../src/lib/securityCore.ts');
  const cfg = read('../src/lib/config.ts');
  const eas = JSON.parse(read('../eas.json'));

  check('M-15 login.tsx carries no testCode anywhere', !login.includes('testCode'), 'params = phone only');
  check('M-15 otp.tsx reads no testCode param', !otpScreen.includes('params.testCode') && !otpScreen.includes('testCode?: string'), 'param type = phone only');
  check('H-23 otp banner sourced from pilot-gated holder', otpScreen.includes('getPilotTestCode') && otpLib.includes('pilotOtpTestEnabled'), 'getPilotTestCode returns undefined outside dev+pilot');
  check('C-04 AuthContext has no Math.random token minting', !auth.includes('Math.random('), 'expo-crypto CSPRNG');
  check('C-04 AuthContext gates privileged mint + server verify', auth.includes('canMintLocalSession') && auth.includes('verifyServerSession'), 'fail-closed restore');
  check('M-09 AuthContext purges expired sessions on load', auth.includes('partitionSessions') && auth.includes('removeSession'), 'purge on load');
  check('C-04 AuthContext stores current token in SecureStore', auth.includes('expo-secure-store') && auth.includes('isAvailableAsync'), 'SecureStore + web fallback');
  check('C-05 otp.ts uses expo-crypto SHA-256 + CSPRNG bytes', otpLib.includes('getRandomBytesAsync') && otpLib.includes('CryptoDigestAlgorithm.SHA256'), 'no Math.random, no djb2');
  check('C-05 no Math.random( / djb2 left in OTP path', !otpLib.includes('Math.random(') && !core.includes('Math.random(') && !core.includes('5381'), 'crypto only');
  check('C-01 config pilot OTP gate needs __DEV__ + explicit flag', cfg.includes('pilotOtpTestEnabled') && cfg.includes('EXPO_PUBLIC_PILOT_OTP'), 'triple gate');
  check('C-01 eas.json production pins EXPO_PUBLIC_ENV=production', eas.build.production.env?.EXPO_PUBLIC_ENV === 'production', `env=${JSON.stringify(eas.build.production.env)}`);
  check('L-09 eas.json production autoIncrement on', eas.build.production.autoIncrement === true, `autoIncrement=${eas.build.production.autoIncrement}`);
}

if (!ok) { console.log('L1 FIX CHECK: FAIL'); process.exit(1); }
console.log('L1 FIX CHECK: ALL PASS');

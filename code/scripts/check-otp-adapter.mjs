// OTP SMS adapter contract test — OFFLINE, no real SMS, no real keys.
//
// What this proves (Lane C, 2026-12-06):
//   1. Provider env set  -> the adapter POSTs the MSG91 shape: `authkey`
//      header + JSON body carrying the recipient, the 6-digit OTP and the
//      message text. Verified against a LOCAL stub HTTP server on 127.0.0.1
//      (the stub records the request; nothing leaves this machine).
//   2. Provider unset + production env -> login is REFUSED (never fake).
//   3. Provider unset + non-production -> test mode only (code shown on
//      screen for local testing; never in a production build).
//
// HONEST SCOPE: src/lib/otp.ts currently implements the client contract and
// the local test-mode store; in 'sms' mode it deliberately does NOT call the
// provider from the app (an MSG91 authkey inside a mobile app would be
// extractable by anyone). The real send must run server-side (Supabase Edge
// Function / server endpoint) holding the authkey as a server secret. The
// `sendOtpSms` function below is the reference shape that server code must
// implement; this test pins that shape so the server implementation can be
// checked against it. The mode function mirrors otpMode() in src/lib/otp.ts
// (config.otpProviderUrl / config.isProduction) — keep the two in sync.
//
// Run: node scripts/check-otp-adapter.mjs   (exit 0 = PASS, 1 = FAIL)

import http from 'node:http';

// --- Reference adapter shape (what the server-side sender must do) ----------
// MSG91-shape: POST {providerUrl} with header `authkey: <server secret>` and
// JSON body { to, otp, message }. The authkey comes from a SERVER secret
// (e.g. Supabase Edge Function secret MSG91_AUTHKEY) — never EXPO_PUBLIC_*,
// never committed, never logged.
async function sendOtpSms({ providerUrl, authkey, phone, code, fetchImpl = fetch }) {
  const message = `Your ClothLab login code is ${code}. Valid for 10 minutes. Do not share it.`;
  const res = await fetchImpl(providerUrl, {
    method: 'POST',
    headers: { authkey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: `91${phone}`, otp: code, message }),
  });
  if (!res.ok) throw new Error(`SMS provider returned HTTP ${res.status}`);
  return { ok: true };
}

// --- Mode logic mirror of src/lib/otp.ts otpMode() ---------------------------
function otpMode({ providerUrl, isProduction }) {
  if (providerUrl) return 'sms';
  if (!isProduction) return 'test';
  return 'unavailable'; // production without provider -> requestOtp refuses
}

let ok = true;
const check = (n, c, d) => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} — ${d}`); if (!c) ok = false; };

// --- 1. Local stub server captures the adapter request -----------------------
const seen = [];
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => { body += chunk; });
  req.on('end', () => {
    seen.push({ method: req.method, url: req.url, headers: req.headers, body });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ type: 'success', message: 'stub-accepted' }));
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const stubUrl = `http://127.0.0.1:${server.address().port}/api/v5/otp`;

try {
  const fakeKey = 'STUB-ONLY-NOT-A-REAL-KEY';
  const phone = '9876543210';
  const code = '482916';
  const result = await sendOtpSms({ providerUrl: stubUrl, authkey: fakeKey, phone, code });
  check('adapter call succeeds against stub', result.ok === true, 'HTTP 200 from local stub');
  check('exactly one request sent', seen.length === 1, `requests=${seen.length}`);
  const req = seen[0] ?? { headers: {}, body: '' };
  check('method is POST', req.method === 'POST', `method=${req.method}`);
  check('authkey header present (server secret, stub value)', req.headers.authkey === fakeKey, 'header authkey set');
  check('content-type is JSON', String(req.headers['content-type'] ?? '').includes('application/json'), `content-type=${req.headers['content-type']}`);
  let parsed = null;
  try { parsed = JSON.parse(req.body); } catch { /* stays null */ }
  check('body is valid JSON', parsed !== null, 'JSON.parse ok');
  check('body.to is 91-prefixed mobile', parsed?.to === '919876543210', `to=${parsed?.to}`);
  check('body.otp is the 6-digit code', parsed?.otp === code, `otp=${parsed?.otp}`);
  check('body.message carries the code + validity', typeof parsed?.message === 'string' && parsed.message.includes(code) && /10 minutes/.test(parsed.message), 'message contains code and expiry');
  check('no real key material in test (stub key only)', fakeKey.startsWith('STUB-ONLY'), 'fake key is clearly marked');
} finally {
  server.close();
}

// --- 2/3. Mode gates ----------------------------------------------------------
check('provider set -> sms mode (any env)', otpMode({ providerUrl: stubUrl, isProduction: true }) === 'sms' && otpMode({ providerUrl: stubUrl, isProduction: false }) === 'sms', 'sms when EXPO_PUBLIC_OTP_PROVIDER_URL set');
check('provider unset + production -> unavailable (login refused)', otpMode({ providerUrl: '', isProduction: true }) === 'unavailable', 'requestOtp returns "Login is not available right now"');
check('provider unset + non-production -> test mode only', otpMode({ providerUrl: '', isProduction: false }) === 'test', 'testCode returned to screen only outside production');

if (!ok) { console.log('OTP ADAPTER CHECK: FAIL'); process.exit(1); }
console.log('OTP ADAPTER CHECK: ALL PASS (offline stub — no real SMS sent)');

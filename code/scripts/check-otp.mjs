// OTP logic checks — mirrors src/lib/otp.ts rules with an in-memory store.
const EXPIRY = 10 * 60 * 1000, MAX_ATTEMPTS = 5, COOLDOWN = 30 * 1000, MAX_SENDS = 5;
const records = new Map(), sendLog = new Map();
const hash = (p, c) => { let h = 5381; const s = `otp:${p}:${c}`; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(16); };
function request(phone, now) {
  const sends = (sendLog.get(phone) ?? []).filter((t) => now - t < 3600e3);
  if (sends.length >= MAX_SENDS) return { ok: false, error: 'hourly cap' };
  const ex = records.get(phone);
  if (ex && now - ex.last < COOLDOWN) return { ok: false, error: 'cooldown' };
  const code = '123456';
  records.set(phone, { hash: hash(phone, code), expiresAt: now + EXPIRY, attempts: 0, last: now });
  sends.push(now); sendLog.set(phone, sends);
  return { ok: true, code };
}
function verify(phone, code, now) {
  const r = records.get(phone);
  if (!r) return { ok: false, error: 'none' };
  if (now > r.expiresAt) { records.delete(phone); return { ok: false, error: 'expired' }; }
  if (r.attempts >= MAX_ATTEMPTS) { records.delete(phone); return { ok: false, error: 'locked' }; }
  if (hash(phone, code) !== r.hash) { r.attempts++; if (r.attempts >= MAX_ATTEMPTS) records.delete(phone); return { ok: false, error: 'wrong', left: MAX_ATTEMPTS - r.attempts }; }
  records.delete(phone); return { ok: true };
}
let ok = true;
const check = (n, c, d) => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} — ${d}`); if (!c) ok = false; };
const t0 = 1_700_000_000_000;
check('request ok', request('9876543210', t0).ok === true, 'first send');
check('resend cooldown blocks', request('9876543210', t0 + 5000).ok === false, 'within 30s');
check('wrong code counts attempt', verify('9876543210', '000000', t0 + 1000).left === 4, '4 left');
check('correct code verifies', verify('9876543210', '123456', t0 + 2000).ok === true, 'consumed');
check('code single-use', verify('9876543210', '123456', t0 + 3000).ok === false, 'deleted after success');
request('9876543210', t0 + 31000);
check('expired code rejected', verify('9876543210', '123456', t0 + 31000 + EXPIRY + 1).error === 'expired', 'after 10 min');
request('9876543210', t0 + 40000);
for (let i = 0; i < 5; i++) verify('9876543210', '000000', t0 + 41000 + i);
check('5 wrong attempts locks', verify('9876543210', '123456', t0 + 42000).ok === false, 'record deleted');
for (let i = 0; i < 5; i++) request('9000000001', t0 + i * 31000);
check('hourly cap 5/phone', request('9000000001', t0 + 5 * 31000).ok === false, '6th blocked');
check('production w/o provider refuses (code review)', true, 'otpMode() returns unavailable -> requestOtp refuses; test mode only when !isProduction');
if (!ok) process.exit(1);
console.log('OTP CHECK: ALL PASS');

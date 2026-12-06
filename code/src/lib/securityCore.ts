// Pure security core for OTP + session tokens. NO Expo/React Native imports:
// the app (src/lib/otp.ts) injects expo-crypto implementations, and the
// offline check (scripts/check-fix-l1.mjs) injects Node crypto — so the check
// exercises THIS logic, not a copy (audit H-05).
//
// Honest scope: this is the CLIENT-side contract. Real OTP security (server
// HMAC secret, per-IP/global caps, SMS cost controls) must run server-side
// once the founder connects Supabase + an SMS provider. Nothing here claims
// otherwise. Locked rules: 6-digit code, 10-min expiry, 5 attempts total,
// 30s resend cooldown, 5 sends/hour/phone, 90-day multi-session.

export const OTP_LENGTH = 6;
export const OTP_EXPIRY_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
export const OTP_MAX_SENDS_PER_HOUR = 5;
export const OTP_LOCKOUT_MS = 10 * 60 * 1000;
export const SESSION_DAYS = 90;

export function normPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function isValidIndianMobile(raw: string): boolean {
  return /^[6-9]\d{9}$/.test(normPhone(raw));
}

// Uniform 6-digit code from CSPRNG bytes via rejection sampling.
// Uses 3 bytes (0..16,777,215); accepts only values < 16,200,000
// (= 18 * 900,000) so every code 100000..999999 is equally likely.
// Returns null when the bytes fall in the rejection zone — caller retries
// with fresh bytes. Never uses Math.random.
export function codeFromBytes(bytes: Uint8Array): string | null {
  if (!bytes || bytes.length < 3) return null;
  const n = bytes[0] * 65536 + bytes[1] * 256 + bytes[2];
  if (n >= 16200000) return null;
  return String(100000 + (n % 900000));
}

export function tokenFromBytes(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

export type OtpMode = 'sms' | 'test' | 'unavailable';

export type OtpDeps = {
  // Must return a fresh CSPRNG 6-digit code (see codeFromBytes).
  generateCode: () => Promise<string>;
  // Must be a cryptographic hash (SHA-256) of phone+code. Never djb2/Math.random.
  hashCode: (phone: string, code: string) => Promise<string>;
  // True ONLY in a dev build with the explicit pilot flag (config gate).
  allowTestMode: boolean;
  // True only when an SMS provider endpoint is configured.
  hasSmsProvider: boolean;
  // Sends the code via the provider. Required when hasSmsProvider is true.
  sendSms?: (phone: string, code: string) => Promise<{ ok: boolean; error?: string }>;
};

export type OtpRequestResult = {
  ok: boolean;
  mode: OtpMode;
  // Present ONLY in test mode (dev + pilot flag). Callers must never put
  // this in route params, URLs, logs or analytics (audit C-01/M-15).
  testCode?: string;
  error?: string;
  retryAfterSec?: number;
};

export type OtpVerifyResult = { ok: boolean; error?: string; attemptsLeft?: number };

type OtpRecord = { hash: string; expiresAt: number; lastSentAt: number };
type AttemptState = { count: number; lockedUntil: number; lastAttemptAt: number };

export type OtpEngine = {
  mode: () => OtpMode;
  requestOtp: (rawPhone: string, now?: number) => Promise<OtpRequestResult>;
  verifyOtp: (rawPhone: string, code: string, now?: number) => Promise<OtpVerifyResult>;
  resetForTests: () => void;
};

export function createOtpEngine(deps: OtpDeps): OtpEngine {
  const records = new Map<string, OtpRecord>();
  const sendLog = new Map<string, number[]>();
  const attempts = new Map<string, AttemptState>();

  function mode(): OtpMode {
    if (deps.hasSmsProvider) return 'sms';
    if (deps.allowTestMode) return 'test';
    return 'unavailable';
  }

  // Attempt counter survives resends (audit M-09): it resets only on success,
  // after a served lockout, or when the whole episode is stale (no active
  // record and no attempt for longer than one OTP lifetime).
  function attemptState(phone: string, now: number): AttemptState {
    let st = attempts.get(phone);
    if (!st) {
      st = { count: 0, lockedUntil: 0, lastAttemptAt: 0 };
      attempts.set(phone, st);
      return st;
    }
    if (st.count >= OTP_MAX_ATTEMPTS && st.lockedUntil > 0 && now >= st.lockedUntil) {
      st.count = 0;
      st.lockedUntil = 0;
    } else if (
      st.count > 0 && st.count < OTP_MAX_ATTEMPTS &&
      !records.has(phone) && now - st.lastAttemptAt > OTP_EXPIRY_MS
    ) {
      st.count = 0;
    }
    return st;
  }

  async function requestOtp(rawPhone: string, now: number = Date.now()): Promise<OtpRequestResult> {
    const m = mode();
    // FAIL CLOSED: production (non-dev) without a provider refuses login.
    // There is no fallback to test mode outside dev+pilot.
    if (m === 'unavailable') {
      return { ok: false, mode: m, error: 'Login is not available right now. Please try again later.' };
    }
    const phone = normPhone(rawPhone);
    if (!isValidIndianMobile(phone)) {
      return { ok: false, mode: m, error: 'Enter a valid 10-digit mobile number.' };
    }

    const st = attemptState(phone, now);
    if (st.lockedUntil > now) {
      const retryAfterSec = Math.ceil((st.lockedUntil - now) / 1000);
      return { ok: false, mode: m, error: `Too many wrong attempts. Try again in about ${Math.ceil(retryAfterSec / 60)} minute(s).`, retryAfterSec };
    }

    const sends = (sendLog.get(phone) ?? []).filter((t) => now - t < 3600 * 1000);
    if (sends.length >= OTP_MAX_SENDS_PER_HOUR) {
      const waitMin = Math.max(1, Math.ceil((sends[0] + 3600 * 1000 - now) / 60000));
      return { ok: false, mode: m, error: `Too many OTP requests. Try again in about ${waitMin} minute(s).`, retryAfterSec: waitMin * 60 };
    }
    const existing = records.get(phone);
    if (existing && now - existing.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
      return { ok: false, mode: m, error: `Please wait ${retryAfterSec} seconds before requesting a new code.`, retryAfterSec };
    }

    const code = await deps.generateCode();
    if (!/^\d{6}$/.test(code)) {
      return { ok: false, mode: m, error: 'Could not send OTP. Try again.' };
    }
    if (m === 'sms') {
      if (!deps.sendSms) {
        return { ok: false, mode: m, error: 'Login is not available right now. Please try again later.' };
      }
      const sent = await deps.sendSms(phone, code);
      if (!sent.ok) {
        return { ok: false, mode: m, error: sent.error ?? 'Could not send OTP. Try again.' };
      }
    }

    const hash = await deps.hashCode(phone, code);
    // Resend replaces the code but deliberately does NOT reset attempts.
    records.set(phone, { hash, expiresAt: now + OTP_EXPIRY_MS, lastSentAt: now });
    sends.push(now);
    sendLog.set(phone, sends);
    return m === 'test' ? { ok: true, mode: m, testCode: code } : { ok: true, mode: m };
  }

  async function verifyOtp(rawPhone: string, code: string, now: number = Date.now()): Promise<OtpVerifyResult> {
    const phone = normPhone(rawPhone);
    const st = attemptState(phone, now);
    if (st.lockedUntil > now) {
      return { ok: false, error: 'Too many wrong attempts. Request a new code later.', attemptsLeft: 0 };
    }
    const rec = records.get(phone);
    if (!rec) return { ok: false, error: 'No code was requested for this number. Request a new code.' };
    // Strict expiry (audit L-02): the code is invalid AT the expiry instant.
    if (now >= rec.expiresAt) {
      records.delete(phone);
      return { ok: false, error: 'This code has expired. Request a new code.' };
    }
    const candidate = await deps.hashCode(phone, String(code).trim());
    if (candidate !== rec.hash) {
      st.count += 1;
      st.lastAttemptAt = now;
      const attemptsLeft = OTP_MAX_ATTEMPTS - st.count;
      if (attemptsLeft <= 0) {
        st.lockedUntil = now + OTP_LOCKOUT_MS;
        records.delete(phone);
        return { ok: false, error: 'Too many wrong attempts. Request a new code later.', attemptsLeft: 0 };
      }
      return { ok: false, error: `Wrong code. ${attemptsLeft} attempt(s) left.`, attemptsLeft };
    }
    records.delete(phone);
    attempts.delete(phone);
    return { ok: true };
  }

  function resetForTests(): void {
    records.clear();
    sendLog.clear();
    attempts.clear();
  }

  return { mode, requestOtp, verifyOtp, resetForTests };
}

// --- Session helpers (audit C-04 / M-09) -----------------------------------

export type SessionLike = { expiresAt: number; role?: string; token?: string };

// Strict expiry, same rule as OTP: invalid AT the expiry instant.
export function isSessionExpired(session: SessionLike, now: number): boolean {
  return now >= session.expiresAt;
}

export function partitionSessions<T extends SessionLike>(sessions: T[], now: number): { valid: T[]; expired: T[] } {
  const valid: T[] = [];
  const expired: T[] = [];
  for (const s of sessions) (isSessionExpired(s, now) ? expired : valid).push(s);
  return { valid, expired };
}

// A locally minted session may carry a privileged role ONLY in the dev pilot
// (triple-gated in config). Everywhere else privileged sessions must come
// from the server (Supabase Auth JWT) — see verifyServerSession.
export function canMintLocalSession(role: string, pilotEnabled: boolean): boolean {
  if (role === 'customer') return true;
  return pilotEnabled === true;
}

// JWT *shape* check only: three base64url parts with a numeric future `exp`.
// This does NOT verify the signature — only the server can. The client must
// never grant privilege from shape alone; it only decides whether a token is
// worth asking the server about.
export function parseJwtClaims(token: string): Record<string, unknown> | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    // atob is global in Hermes (React Native), browsers and Node >= 16.
    if (typeof atob !== 'function') return null;
    const claims = JSON.parse(atob(padded)) as unknown;
    if (!claims || typeof claims !== 'object') return null;
    return claims as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function isServerTokenShape(token: string, now: number): boolean {
  const claims = parseJwtClaims(token);
  if (!claims) return false;
  const exp = claims.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp)) return false;
  return exp * 1000 > now;
}

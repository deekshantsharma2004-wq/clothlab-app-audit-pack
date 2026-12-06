// App-side OTP wiring. All rules live in securityCore.ts (pure, tested by
// scripts/check-fix-l1.mjs with the same code). This module only injects
// the platform crypto: CSPRNG bytes + SHA-256 via expo-crypto (SDK 58).
//
// Honest scope: SMS is NOT connected yet (see smsProvider.ts). In any
// non-dev build without a configured provider, login is refused — test
// mode exists only in a dev build with EXPO_PUBLIC_PILOT_OTP=1 (audit
// C-01). The test code is kept in memory only and is never put in route
// params, URLs or logs (audit M-15). Server-side OTP (HMAC secret,
// per-IP/global caps) remains a founder connect step.
import * as Crypto from 'expo-crypto';
import { config, pilotOtpTestEnabled } from './config';
import { createSmsProvider } from './smsProvider';
import {
  codeFromBytes,
  createOtpEngine,
  normPhone,
  type OtpRequestResult,
  type OtpVerifyResult,
} from './securityCore';

export {
  OTP_LENGTH,
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_MAX_SENDS_PER_HOUR,
  SESSION_DAYS,
  normPhone,
  isValidIndianMobile,
} from './securityCore';
export type { OtpMode, OtpRequestResult, OtpVerifyResult } from './securityCore';

async function generateCode(): Promise<string> {
  // getRandomBytesAsync uses native CSPRNG (the sync variant falls back to
  // Math.random in dev — deliberately not used).
  for (let i = 0; i < 16; i++) {
    const bytes = await Crypto.getRandomBytesAsync(3);
    const code = codeFromBytes(bytes);
    if (code) return code;
  }
  throw new Error('Could not generate OTP code.');
}

async function hashCode(phone: string, code: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `otp:${phone}:${code}`);
}

const smsProvider = createSmsProvider(config.otpProviderUrl);

const engine = createOtpEngine({
  generateCode,
  hashCode,
  allowTestMode: pilotOtpTestEnabled,
  hasSmsProvider: config.smsProviderConfigured,
  sendSms: (phone, code) => smsProvider.sendOtp(phone, code),
});

export function otpMode() {
  return engine.mode();
}

// In-memory only, pilot test mode only. Never persisted, never in params.
const lastTestCode = new Map<string, string>();

export async function requestOtp(rawPhone: string, now: number = Date.now()): Promise<OtpRequestResult> {
  const res = await engine.requestOtp(rawPhone, now);
  if (res.ok && res.mode === 'test' && res.testCode) {
    lastTestCode.set(normPhone(rawPhone), res.testCode);
  }
  return res;
}

export async function verifyOtp(rawPhone: string, code: string, now: number = Date.now()): Promise<OtpVerifyResult> {
  const res = await engine.verifyOtp(rawPhone, code, now);
  if (res.ok) lastTestCode.delete(normPhone(rawPhone));
  return res;
}

// Returns the pilot test code for display ONLY in dev+pilot mode; in every
// other build this always returns undefined, so production UI can never
// show a code (audit C-01 / H-23).
export function getPilotTestCode(phone: string): string | undefined {
  if (!pilotOtpTestEnabled) return undefined;
  return lastTestCode.get(phone);
}

export function _resetOtpStoreForTests(): void {
  engine.resetForTests();
  lastTestCode.clear();
}

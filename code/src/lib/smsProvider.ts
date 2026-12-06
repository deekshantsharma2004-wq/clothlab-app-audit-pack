// SMS provider adapter — CONNECT-READY, NOT CONNECTED (audit C-05).
//
// Status today: no SMS provider is connected. No MSG91 account, no DLT
// registration, no server endpoint exists yet. This module defines the
// contract so the founder only has to connect the provider later; until
// then production login is REFUSED (see securityCore mode 'unavailable').
//
// Design (security): the app must NEVER hold the MSG91 authkey — anything
// shipped in a mobile app is extractable. The configured URL
// (EXPO_PUBLIC_SMS_PROVIDER_URL / EXPO_PUBLIC_OTP_PROVIDER_URL) points to a
// SERVER endpoint (e.g. Supabase Edge Function) that holds the authkey as a
// server secret and forwards to MSG91. The server should eventually also
// own code generation + HMAC + per-IP/global caps; that server work is a
// founder connect step, not done here.
// This module intentionally has no imports so the offline check can load
// the real adapter in Node; the app wires the configured instance in
// src/lib/otp.ts.

export type SmsSendResult = { ok: boolean; error?: string };

export interface SmsProvider {
  isConfigured: () => boolean;
  sendOtp: (phone: string, code: string) => Promise<SmsSendResult>;
}

export function createSmsProvider(endpointUrl: string): SmsProvider {
  const url = String(endpointUrl || '').trim();
  return {
    isConfigured: () => url.length > 0,
    async sendOtp(phone: string, code: string): Promise<SmsSendResult> {
      if (!url) {
        // Fail closed: never pretend an SMS was sent.
        return { ok: false, error: 'Login is not available right now. Please try again later.' };
      }
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, code }),
        });
        if (!res.ok) return { ok: false, error: 'Could not send OTP. Try again.' };
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not send OTP. Check your connection and try again.' };
      }
    },
  };
}

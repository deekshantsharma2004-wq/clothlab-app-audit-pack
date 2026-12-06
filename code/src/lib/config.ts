// App configuration. Founder-decision items are flagged, never silently finalised.
export const config = {
  // Feature toggles (mirror website settings.features; admin can change at runtime)
  features: { calculator: true, stainGuide: true, timeline: true },
  // FOUNDER DECISION PENDING: must the customer approve the final counted bill
  // before cleaning starts? Default OFF until founder decides.
  finalBillApprovalRequired: false,
  // FOUNDER DECISION PENDING: exact serviceable PIN list. Empty = Jaipur 20 km
  // wording check only (manual address). Fill via admin/env when decided.
  serviceablePins: [] as string[],
  serviceAreaWording: 'Jaipur, within a 20 km radius of the city centre',
  // Offer gate (admin switch + optional date window, IST calendar dates)
  offerActive: true,
  offerStart: '',
  offerEnd: '',
  supportEmail: 'clothlabdotin@gmail.com',
  // WhatsApp publish decision PENDING — keep empty until founder says yes.
  supportWhatsApp: process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP ?? '',
  // OTP provider endpoint (SERVER-side sender, e.g. a Supabase Edge Function
  // that holds the MSG91 authkey as a server secret). Empty = not configured.
  // The authkey must NEVER be an EXPO_PUBLIC_* value or live in the app.
  otpProviderUrl: process.env.EXPO_PUBLIC_SMS_PROVIDER_URL ?? process.env.EXPO_PUBLIC_OTP_PROVIDER_URL ?? '',
  smsProviderConfigured: Boolean(process.env.EXPO_PUBLIC_SMS_PROVIDER_URL ?? process.env.EXPO_PUBLIC_OTP_PROVIDER_URL),
  isProduction: process.env.EXPO_PUBLIC_ENV === 'production',
};

// HIGH-2 gate (Guardian 2026-12-06): the pilot "Continue as Admin" shortcut
// must NEVER ship in a store/EAS production build. It is enabled ONLY when
// ALL of: dev build (__DEV__), explicit opt-in flag EXPO_PUBLIC_PILOT_ADMIN=1,
// and env is not production. Default is OFF everywhere. Production admin
// requires real server auth + 2FA (schema in supabase/schema.sql is 2FA-ready).
declare const __DEV__: boolean;
export const pilotAdminEnabled: boolean =
  typeof __DEV__ !== 'undefined' && __DEV__ === true &&
  process.env.EXPO_PUBLIC_PILOT_ADMIN === '1' &&
  process.env.EXPO_PUBLIC_ENV !== 'production';

// C-01 gate (audit 2026-12-06): OTP test mode (code shown on screen) is
// allowed ONLY in a dev build (__DEV__) with the explicit pilot flag
// EXPO_PUBLIC_PILOT_OTP=1 and a non-production env. Any non-dev build
// (preview/production EAS) can NEVER enter test mode: without a configured
// SMS provider, login is refused — never a silent fallback to test mode.
export const pilotOtpTestEnabled: boolean =
  typeof __DEV__ !== 'undefined' && __DEV__ === true &&
  process.env.EXPO_PUBLIC_PILOT_OTP === '1' &&
  process.env.EXPO_PUBLIC_ENV !== 'production';

export function offerGateOpen(todayIso: string): boolean {
  if (!config.offerActive) return false;
  if (config.offerStart && todayIso < config.offerStart) return false;
  if (config.offerEnd && todayIso > config.offerEnd) return false;
  return true;
}

export function isServiceablePin(pin: string): boolean {
  if (config.serviceablePins.length === 0) return true; // list pending — wording check only
  return config.serviceablePins.includes(pin.trim());
}

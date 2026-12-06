// Backend-ready placeholder ONLY. No live connection, no keys in code.
// Founder will connect his own Supabase project later via environment variables.
// See supabase/schema.sql and .env.example. The old Firebase project is NOT used.
import { isServerTokenShape } from './securityCore';

export const backendConfig = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  isConfigured: Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY),
};
export function getBackendStatus(): string {
  return backendConfig.isConfigured ? 'Backend configured (founder account)' : 'Backend not connected yet — pilot runs on local catalogue data';
}

export type ServerSession = { phone: string; role: 'customer' | 'admin' | 'partner' };

// Pure parse of a Supabase Auth /auth/v1/user payload into a ServerSession.
// SECURITY (Guardian fix, Lane B 2026-12-06): the role comes from
// app_metadata ONLY. user_metadata is editable by the user themselves via
// the Auth API, so a role read from there would let any customer promote
// themselves to admin. The phone likewise comes only from the top-level
// server-set `phone` field, never from user_metadata. Exported pure so the
// offline check (scripts/check-sync-lane-b.mjs) unit-tests this rule
// without a live backend.
export function parseServerSession(user: unknown): ServerSession | null {
  if (!user || typeof user !== 'object') return null;
  const u = user as {
    phone?: unknown;
    app_metadata?: { role?: unknown };
  };
  const roleRaw = u.app_metadata?.role;
  const role: ServerSession['role'] = roleRaw === 'admin' || roleRaw === 'partner' ? roleRaw : 'customer';
  const phone = String(typeof u.phone === 'string' ? u.phone : '').replace(/\D/g, '').slice(-10);
  if (!phone) return null;
  return { phone, role };
}

// Server-verifiable session check (audit C-04). FAILS CLOSED: returns null
// when the backend is not connected, when the token is not JWT-shaped, or
// when the server does not confirm it. Privileged roles (admin/partner)
// must come from server claims (Supabase Auth app_metadata) — never from a
// locally stored role string. NOT live-tested: no backend exists yet; the
// fetch shape is the connect-ready contract for the founder's project.
export async function verifyServerSession(token: string, now: number = Date.now()): Promise<ServerSession | null> {
  if (!backendConfig.isConfigured) return null;
  if (!isServerTokenShape(token, now)) return null;
  try {
    const res = await fetch(`${backendConfig.supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
      headers: {
        apikey: backendConfig.supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) return null;
    return parseServerSession(await res.json());
  } catch {
    return null;
  }
}

import React, { createContext, useContext, useEffect, useState } from 'react';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { store, type Session } from '../lib/store';
import { SESSION_DAYS } from '../lib/otp';
import { pilotAdminEnabled } from '../lib/config';
import { canMintLocalSession, partitionSessions, tokenFromBytes } from '../lib/securityCore';
import { verifyServerSession } from '../lib/supabase';

type AuthCtx = {
  session: Session | null;
  loading: boolean;
  login: (phone: string, role?: Session['role']) => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);
const CURRENT_KEY = 'cl_current_token';

// Current-token storage: SecureStore (Keychain/Keystore) where available.
// Web has no SecureStore — fall back to AsyncStorage there (web is a
// preview surface, not a store target). Session records still live in
// AsyncStorage via store.ts until the backend is connected.
async function secureGet(key: string): Promise<string | null> {
  try {
    if (await SecureStore.isAvailableAsync()) return await SecureStore.getItemAsync(key);
  } catch { /* fall through */ }
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  return AsyncStorage.getItem(key);
}
async function secureSet(key: string, value: string): Promise<void> {
  try {
    if (await SecureStore.isAvailableAsync()) { await SecureStore.setItemAsync(key, value); return; }
  } catch { /* fall through */ }
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  await AsyncStorage.setItem(key, value);
}
async function secureDelete(key: string): Promise<void> {
  try {
    if (await SecureStore.isAvailableAsync()) { await SecureStore.deleteItemAsync(key); return; }
  } catch { /* fall through */ }
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  await AsyncStorage.removeItem(key);
}

async function mintToken(prefix: string): Promise<string> {
  const bytes = await Crypto.getRandomBytesAsync(24);
  return `${prefix}${tokenFromBytes(bytes)}`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const now = Date.now();
        // M-09 hygiene: purge expired sessions on load.
        const all = await store.getSessions();
        const { valid, expired } = partitionSessions(all, now);
        for (const s of expired) await store.removeSession(s.token);

        const token = await secureGet(CURRENT_KEY);
        if (token) {
          const found = valid.find((s) => s.token === token);
          if (found) {
            if (found.role === 'customer') {
              setSession(found);
            } else if (pilotAdminEnabled) {
              // Dev pilot only: locally minted privileged session.
              setSession(found);
            } else {
              // C-04: privileged sessions must be server-verified. Fails
              // closed while no backend is connected.
              const server = await verifyServerSession(found.token, now);
              if (server && server.role === found.role && server.phone === found.phone) {
                setSession(found);
              } else {
                await store.removeSession(found.token);
                await secureDelete(CURRENT_KEY);
              }
            }
          }
        }
      } catch { /* first run */ }
      setLoading(false);
    })();
  }, []);

  const login = async (phone: string, role: Session['role'] = 'customer') => {
    // C-04: never mint a privileged session locally outside the dev pilot.
    // Production admin/partner sign-in is server-issued (Supabase Auth).
    if (!canMintLocalSession(role, pilotAdminEnabled)) {
      throw new Error('This sign-in requires server authentication.');
    }
    const prefix = role === 'customer' ? 'sess_' : 'pilot_';
    const s: Session = {
      phone,
      role,
      token: await mintToken(prefix),
      expiresAt: Date.now() + SESSION_DAYS * 24 * 3600 * 1000,
    };
    await store.addSession(s); // multi-session: older sessions stay valid
    await secureSet(CURRENT_KEY, s.token);
    setSession(s);
  };

  const logout = async () => {
    if (session) await store.removeSession(session.token);
    await secureDelete(CURRENT_KEY);
    setSession(null);
  };

  return <Ctx.Provider value={{ session, loading, login, logout }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

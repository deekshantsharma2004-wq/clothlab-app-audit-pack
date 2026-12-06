import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BasketLine, Slot } from '../lib/types';
import { calcBasket, type BasketTotals, type Promo } from '../lib/pricing';
import { clampQty, resolveBasketLines } from '../lib/orders';
import { services } from '../data/catalogue';

type BasketCtx = {
  lines: BasketLine[];
  add: (line: Omit<BasketLine, 'qty'>) => void;
  remove: (key: string) => void;
  setQty: (key: string, qty: number) => void;
  clear: () => void;
  totals: BasketTotals;
  qtyOf: (key: string) => number;
  slot: Slot | null;
  setSlot: (s: Slot | null) => void;
  promo: Promo | null;
  setPromo: (p: Promo | null) => void;
};

const Ctx = createContext<BasketCtx | null>(null);

const BASKET_KEY = 'cl_basket';

type PersistedBasket = { lines: BasketLine[]; slot: Slot | null; promo: Promo | null };

// Re-resolve a line against the CURRENT catalogue (M-08): repeat orders carry
// old snapshot prices — the basket must always show today's price/unit.
// Falls back to the passed line if the key no longer exists (booking will
// then surface the clear "no longer available" error).
function reresolve(line: Omit<BasketLine, 'qty'>): Omit<BasketLine, 'qty'> {
  const resolved = resolveBasketLines(services, [{ key: line.key, qty: 1 }]);
  if (resolved.lines && resolved.lines[0]) {
    const { qty: _qty, ...fresh } = resolved.lines[0];
    return fresh;
  }
  return line;
}

export function BasketProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<BasketLine[]>([]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [promo, setPromo] = useState<Promo | null>(null);
  const hydrated = useRef(false);

  // Basket survives app kill/restart (M-07).
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(BASKET_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as PersistedBasket;
          if (Array.isArray(saved.lines)) setLines(saved.lines.map((l) => ({ ...l, qty: clampQty(l.qty) })));
          if (saved.slot) setSlot(saved.slot);
          if (saved.promo) setPromo(saved.promo);
        }
      } catch { /* corrupted basket storage — start empty */ }
      hydrated.current = true;
    })();
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    AsyncStorage.setItem(BASKET_KEY, JSON.stringify({ lines, slot, promo } satisfies PersistedBasket)).catch(() => {});
  }, [lines, slot, promo]);

  const add = (line: Omit<BasketLine, 'qty'>) => {
    const fresh = reresolve(line);
    setLines((prev) => {
      const existing = prev.find((l) => l.key === fresh.key);
      if (existing) return prev.map((l) => (l.key === fresh.key ? { ...fresh, qty: clampQty(l.qty + 1) } : l));
      return [...prev, { ...fresh, qty: 1 }];
    });
  };
  const remove = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));
  // qty <= 0 removes the line; otherwise clamp to 1–99 (M-03 — never negative).
  const setQty = (key: string, qty: number) =>
    setLines((prev) => (qty <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, qty: clampQty(qty) } : l))));
  // Checkout clear also clears the promo (M-07) so it never leaks into the next basket.
  const clear = () => { setLines([]); setSlot(null); setPromo(null); };
  const qtyOf = (key: string) => lines.find((l) => l.key === key)?.qty ?? 0;
  // NOTE (H-01): no manual first-3 toggle. Offer eligibility is computed from
  // order history at review/booking — the single source of truth. Basket
  // totals here are a preview without the history-based offer.
  const totals = useMemo(() => calcBasket(lines, { promo }), [lines, promo]);

  return <Ctx.Provider value={{ lines, add, remove, setQty, clear, totals, qtyOf, slot, setSlot, promo, setPromo }}>{children}</Ctx.Provider>;
}

export function useBasket(): BasketCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useBasket must be used inside BasketProvider');
  return ctx;
}

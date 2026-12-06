import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { EmptyState, PrimaryButton } from '../components/ui';
import { store } from '../lib/store';
import { STATUS_WORDING, type Order } from '../lib/orders';
import { formatINR } from '../lib/pricing';
import { useAuth } from '../context/AuthContext';
import { pilotAdminEnabled } from '../lib/config';
import { theme, fonts } from '../theme';

// Strict non-negative integer parse for counted quantities.
function parseCount(raw: string): number | null {
  const t = raw.trim();
  if (!/^\d+$/.test(t)) return null;
  const v = Number(t);
  return Number.isSafeInteger(v) ? v : null;
}

// PARTNER / RIDER — assigned list + count entry, scoped to the signed-in
// partner's own identity (H-13). Customer name/phone/address are shown only
// while a job is active; delivered/cancelled history shows no personal data.
// Counting captures PIECES per line via store.recordPartnerCount (M-10) —
// never rupees; the final bill stays an admin-confirmed amount. Status
// moves go through store.transitionOrderStatus (single transition function).
// English professional UI per founder rule; partner language choice flagged
// for founder decision.
export default function PartnerScreen() {
  const { session, login } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [counts, setCounts] = useState<Record<string, Record<string, string>>>({});
  const [msg, setMsg] = useState('');

  // Partner identity comes from the session, never a hardcoded id. In the
  // pilot the partner login uses phone 'partner-1', which is also what the
  // admin "Assign to Partner (Pilot)" action writes — so pilot flow works.
  const partnerId = session?.phone ?? '';

  const mine = (all: Order[], id: string) =>
    all.filter((o) => !o.deleted && id !== '' && o.partnerId === id).sort((a, b) => a.pickupDate.localeCompare(b.pickupDate));
  const load = async () => {
    setOrders(mine(await store.getAllOrders(session?.role), partnerId));
  };

  // Fetch assigned work once a partner/admin session exists. State is set
  // only inside the async fetch; cancelled flag drops stale results.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (session?.role !== 'partner' && session?.role !== 'admin') return;
      const all = await store.getAllOrders(session.role);
      if (cancelled) return;
      setOrders(all.filter((o) => !o.deleted && session.phone !== '' && o.partnerId === session.phone).sort((a, b) => a.pickupDate.localeCompare(b.pickupDate)));
    })();
    return () => { cancelled = true; };
  }, [session]);

  if (!session || (session.role !== 'partner' && session.role !== 'admin')) {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Partner area"
          body={`For ClothLab pickup & delivery partners only. Production requires partner login issued by ClothLab operations.${pilotAdminEnabled ? ' Pilot access (dev only) creates a local partner session.' : ''}`}
          actionLabel="Back to Home"
          onAction={() => router.replace('/')}
        />
        {pilotAdminEnabled ? (
          <View style={{ marginTop: 16, alignSelf: 'stretch' }}>
            <PrimaryButton label="Continue as Partner (Pilot)" onPress={async () => { await login('partner-1', 'partner'); }} />
          </View>
        ) : null}
      </View>
    );
  }

  const countedQty = (order: Order, lineKey: string, fallback: number): number => {
    const raw = counts[order.id]?.[lineKey];
    if (raw === undefined) return fallback;
    return parseCount(raw) ?? fallback;
  };

  const submitCount = async (order: Order) => {
    // Capture counted PIECES per line (M-10/H-13) — never rupees. The store
    // records them (countedPieces) and moves the order to picked-up; the
    // rupee final bill is confirmed separately by admin.
    const countedPieces: Record<string, number> = {};
    for (const l of order.lines) {
      const raw = counts[order.id]?.[l.key] ?? String(l.qty);
      const q = parseCount(raw);
      if (q === null || q > 99) { setMsg(`Enter a counted quantity (whole number, 0–99) for ${l.itemName}.`); return; }
      countedPieces[l.key] = q;
    }
    try {
      await store.recordPartnerCount(order.id, countedPieces, partnerId);
      setMsg(`Count saved for ${order.code}.`);
      load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Count could not be saved. Please reload and try again.');
    }
  };

  const moveStatus = async (order: Order, to: 'out-for-delivery' | 'delivered') => {
    try {
      await store.transitionOrderStatus(order.id, to, partnerId, {
        note: to === 'delivered' ? 'Delivered by partner — payment on delivery' : 'Out for delivery with partner',
      });
      load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Status could not be updated. Please reload and try again.');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.title}>My Pickups & Deliveries</Text>
      <Text style={styles.muted}>Signed in as {partnerId}</Text>
      {msg ? <Text style={styles.msg}>{msg}</Text> : null}
      {orders.length === 0 ? <EmptyState title="You're all caught up" body="Pickups and deliveries assigned to you will appear here with the customer address and slot." /> : orders.map((o) => {
        const active = o.status !== 'delivered' && o.status !== 'cancelled';
        return (
          <View key={o.id} style={styles.card}>
            <Text style={styles.cardTitle}>{o.code} · {STATUS_WORDING[o.status]}</Text>
            {active ? (
              <>
                <Text style={styles.muted}>{o.customerName || 'Customer'} · +91 {o.customerPhone}</Text>
                <Text style={styles.muted}>{o.address} · {o.pickupDate} {o.pickupSlot}</Text>
              </>
            ) : (
              <Text style={styles.muted}>Completed job — customer details hidden.</Text>
            )}
            <Text style={styles.muted}>{o.lines.reduce((n, l) => n + l.qty, 0)} items · Estimated {formatINR(o.estimatedTotal)}{o.finalTotal != null ? ` · Final ${formatINR(o.finalTotal)}` : ''}</Text>
            {o.status === 'confirmed' ? (
              <>
                {o.lines.map((l) => (
                  <View key={l.key} style={styles.countRow}>
                    <Text style={[styles.muted, styles.countLabel]}>{l.itemName}{l.variantName ? ` — ${l.variantName}` : ''} (ordered ×{l.qty})</Text>
                    <TextInput
                      value={counts[o.id]?.[l.key] ?? String(l.qty)}
                      onChangeText={(t) => setCounts({ ...counts, [o.id]: { ...(counts[o.id] ?? {}), [l.key]: t } })}
                      placeholder="Counted"
                      placeholderTextColor={theme.muted}
                      keyboardType="number-pad"
                      style={styles.countInput}
                    />
                  </View>
                ))}
                <Text style={styles.muted}>Total pieces counted: {o.lines.reduce((sum, l) => sum + countedQty(o, l.key, l.qty), 0)}</Text>
                <PrimaryButton label="Save Count (Picked Up)" onPress={() => submitCount(o)} />
              </>
            ) : null}
            {o.status === 'ready' ? <PrimaryButton label="Mark Out for Delivery" onPress={() => moveStatus(o, 'out-for-delivery')} /> : null}
            {o.status === 'out-for-delivery' ? <PrimaryButton label="Mark Delivered (Cash/UPI Collected)" onPress={() => moveStatus(o, 'delivered')} /> : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, padding: 16, justifyContent: 'center' },
  title: { fontFamily: fonts.extraBold, fontSize: 24, color: theme.ink, marginBottom: 4 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: 4, lineHeight: 18 },
  msg: { fontFamily: fonts.medium, fontSize: 13, color: theme.green, marginBottom: 8 },
  card: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 16, marginBottom: 10, gap: 6 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, color: theme.ink },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  countLabel: { flex: 1 },
  countInput: { width: 84, backgroundColor: '#fff', borderWidth: 1, borderColor: theme.line, borderRadius: 10, paddingHorizontal: 10, minHeight: 44, fontFamily: fonts.regular, fontSize: 16, color: theme.ink, textAlign: 'center' },
});

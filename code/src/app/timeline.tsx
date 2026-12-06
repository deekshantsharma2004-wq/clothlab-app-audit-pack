import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { EmptyState, PrimaryButton } from '../components/ui';
import { loadToggles } from '../components/settings';
import { store } from '../lib/store';
import { STATUS_FLOW, STATUS_WORDING, type Order } from '../lib/orders';
import { useAuth } from '../context/AuthContext';
import { theme, fonts } from '../theme';

// Friendly local stamp for timeline entries, e.g. "6 Dec, 2:30 PM".
function formatStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

// Real timeline only (H-22): shows the signed-in customer's most recent
// order progress. No order = honest empty state, never a pre-filled step.
export default function TimelineScreen() {
  const { session } = useAuth();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [order, setOrder] = useState<Order | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const toggles = await loadToggles();
      if (cancelled) return;
      setEnabled(toggles.timeline);
      if (!toggles.timeline || !session) { setOrder(null); return; }
      const mine = (await store.getOrdersForPhone(session.phone)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (!cancelled) setOrder(mine[0] ?? null);
    })();
    return () => { cancelled = true; };
  }, [session]);

  if (enabled === null) {
    return <View style={styles.center}><Text style={styles.muted}>Loading…</Text></View>;
  }
  if (!enabled) {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Order timeline is unavailable right now"
          body="You can always see your order status in My Orders."
          actionLabel="Go to My Orders"
          onAction={() => router.replace('/my-orders')}
        />
      </View>
    );
  }
  if (!session) {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Your order journey, step by step"
          body="Log in to follow your pickup from booking to delivery."
          actionLabel="Log In"
          onAction={() => router.push('/login')}
        />
      </View>
    );
  }
  if (order === undefined) {
    return <View style={styles.center}><Text style={styles.muted}>Loading your orders…</Text></View>;
  }
  if (!order) {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Your first pickup is one tap away"
          body="When you book a pickup, its live progress will appear here — booked, picked up, cleaning, ready and delivered."
          actionLabel="Book a Pickup"
          onAction={() => router.replace('/')}
        />
      </View>
    );
  }

  const stepIndex = STATUS_FLOW.indexOf(order.status);
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.code}>{order.code}</Text>
      <Text style={styles.status}>{STATUS_WORDING[order.status]}</Text>
      <View style={styles.card}>
        {STATUS_FLOW.map((s, i) => {
          const done = order.status !== 'cancelled' && i < stepIndex;
          const current = order.status !== 'cancelled' && i === stepIndex;
          const entry = [...order.history].reverse().find((h) => h.status === s);
          const last = i === STATUS_FLOW.length - 1;
          return (
            <View key={s} style={styles.stepRow}>
              <View style={styles.rail}>
                <View style={[styles.dot, done && styles.dotDone, current && styles.dotCurrent]}>
                  <Text style={[styles.dotText, (done || current) && styles.dotTextActive]}>{done ? '✓' : i + 1}</Text>
                </View>
                {!last ? <View style={[styles.connector, done && styles.connectorDone]} /> : null}
              </View>
              <View style={styles.stepText}>
                <Text style={[styles.stepTitle, current && styles.stepCurrent]}>{STATUS_WORDING[s]}</Text>
                {entry ? <Text style={styles.stepTime}>{formatStamp(entry.at)}{entry.note ? ` · ${entry.note}` : ''}</Text> : null}
              </View>
            </View>
          );
        })}
      </View>
      <View style={{ marginTop: 16 }}>
        <PrimaryButton label="See All My Orders" onPress={() => router.push('/my-orders')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, padding: 16, justifyContent: 'center' },
  code: { fontFamily: fonts.extraBold, fontSize: 24, color: theme.ink },
  status: { fontFamily: fonts.semiBold, fontSize: 15, color: theme.green, marginTop: 4 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, lineHeight: 18 },
  card: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: theme.space.lg, marginTop: theme.space.lg },
  stepRow: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 36 },
  dot: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1.5, borderColor: theme.line, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: theme.green, borderColor: theme.green },
  dotCurrent: { backgroundColor: theme.green, borderColor: theme.accent, borderWidth: 2.5 },
  dotText: { fontFamily: fonts.bold, fontSize: 13, color: theme.muted },
  dotTextActive: { color: '#fff' },
  connector: { width: 2, flex: 1, minHeight: 18, backgroundColor: theme.line, marginVertical: 4 },
  connectorDone: { backgroundColor: theme.green },
  stepText: { flex: 1, paddingBottom: 18 },
  stepTitle: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted },
  stepCurrent: { fontFamily: fonts.bold, color: theme.ink, fontSize: 15 },
  stepTime: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted, marginTop: 3, lineHeight: 16 },
});

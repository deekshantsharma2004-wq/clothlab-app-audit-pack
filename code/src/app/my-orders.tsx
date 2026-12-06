import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { EmptyState, PrimaryButton } from '../components/ui';
import { store } from '../lib/store';
import { STATUS_WORDING, type Order } from '../lib/orders';
import { formatINR } from '../lib/pricing';
import { useAuth } from '../context/AuthContext';
import { theme, fonts } from '../theme';

export default function MyOrdersScreen() {
  const { session } = useAuth();
  // null = still loading (no empty-state flash before orders arrive).
  const [orders, setOrders] = useState<Order[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!session) return;
      const mine = (await store.getOrdersForPhone(session.phone)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (!cancelled) setOrders(mine);
    })();
    return () => { cancelled = true; };
  }, [session]);

  if (!session) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Log in to see your orders</Text>
        <View style={{ marginTop: 16, alignSelf: 'stretch' }}><PrimaryButton label="Log In" onPress={() => router.push('/login')} /></View>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.title}>My Orders</Text>
      {orders === null ? (
        <Text style={styles.muted}>Loading your orders…</Text>
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          body="When you book a pickup, it will appear here with its order code and live status."
          actionLabel="Book a Pickup"
          onAction={() => router.push('/')}
        />
      ) : orders.map((o) => (
        <Link key={o.id} href={`/order/${o.id}`} asChild>
          <Pressable style={styles.card} accessibilityRole="button">
            <View style={styles.row}>
              <Text style={styles.code}>{o.code}</Text>
              <Text style={styles.amount}>{formatINR(o.finalTotal ?? o.estimatedTotal)}</Text>
            </View>
            <Text style={styles.status}>{STATUS_WORDING[o.status]}</Text>
            <Text style={styles.muted}>Pickup: {o.pickupDate} · {o.pickupSlot} · {o.lines.reduce((n, l) => n + l.qty, 0)} items</Text>
          </Pressable>
        </Link>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, padding: 16, justifyContent: 'center' },
  title: { fontFamily: fonts.extraBold, fontSize: 24, color: theme.ink, marginBottom: 12 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: 4, lineHeight: 18 },
  card: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 16, marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  code: { fontFamily: fonts.extraBold, fontSize: 16, color: theme.ink },
  amount: { fontFamily: fonts.bold, fontSize: 15, color: theme.green },
  status: { fontFamily: fonts.semiBold, fontSize: 14, color: theme.ink, marginTop: 6 },
});

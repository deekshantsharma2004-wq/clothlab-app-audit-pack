import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { PrimaryButton } from '../../components/ui';
import { store } from '../../lib/store';
import { STATUS_FLOW, STATUS_WORDING, canCustomerCancel, type Order } from '../../lib/orders';
import { formatINR } from '../../lib/pricing';
import { config } from '../../lib/config';
import { useAuth } from '../../context/AuthContext';
import { useBasket } from '../../context/BasketContext';
import { theme, fonts } from '../../theme';

// Friendly local stamp for timeline entries, e.g. "6 Dec, 2:30 PM".
function formatStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { add, clear } = useBasket();
  // undefined = still loading, null = loaded but not found (honest states,
  // no "not found" flash while the order is being fetched).
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [msg, setMsg] = useState('');

  // Scoped read: a customer can only ever load their own order. State is
  // set only inside the async fetch; cancelled flag drops stale results.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!session) return;
      const mine = await store.getOrdersForPhone(session.phone);
      if (cancelled) return;
      setOrder(mine.find((o) => o.id === String(id)) ?? null);
    })();
    return () => { cancelled = true; };
  }, [session, id]);

  if (!session) return <View style={styles.center}><Text style={styles.muted}>Log in to see this order.</Text></View>;
  if (order === undefined) return <View style={styles.center}><Text style={styles.muted}>Loading your order…</Text></View>;
  if (!order) return <View style={styles.center}><Text style={styles.muted}>Order not found. Please check the order code in My Orders.</Text></View>;

  const stepIndex = STATUS_FLOW.indexOf(order.status);

  const cancel = async () => {
    if (!canCustomerCancel(order)) { setMsg('This order can no longer be cancelled in the app. Please contact support with your order code.'); return; }
    const updated: Order = { ...order, status: 'cancelled', history: [...order.history, { status: 'cancelled', at: new Date().toISOString(), note: 'Cancelled by customer' }] };
    try {
      await store.updateOrder(updated);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not cancel this order. Please contact support with your order code.');
      return;
    }
    await store.logAudit(session.phone, 'order_cancel', order.code);
    setOrder(updated);
    setMsg('Order cancelled. Cancelled orders never use up a first-3-orders offer slot.');
  };

  const repeat = () => {
    clear();
    order.lines.forEach((l) => { for (let i = 0; i < l.qty; i++) add({ key: l.key, serviceSlug: l.serviceSlug, serviceName: l.serviceName, itemName: l.itemName, groupName: l.groupName ?? null, variantName: l.variantName, unit: l.unit, price: l.price, xtraPrice: l.xtraPrice }); });
    router.push('/basket');
  };

  const approveFinalBill = async () => {
    const updated: Order = { ...order, finalBillApproved: true, history: [...order.history, { status: order.status, at: new Date().toISOString(), note: 'Final bill approved by customer' }] };
    try {
      await store.updateOrder(updated);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not save your approval. Please try again.');
      return;
    }
    setOrder(updated);
    setMsg('Final bill approved. Cleaning will proceed.');
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.code}>{order.code}</Text>
      <Text style={styles.status}>{STATUS_WORDING[order.status]}</Text>
      <Text style={styles.muted}>Pickup: {order.pickupDate} · {order.pickupSlot}</Text>
      <Text style={styles.muted}>{order.address}{order.pin ? ` — ${order.pin}` : ''}</Text>

      <View style={styles.card}>
        {order.lines.map((l) => (
          <View key={l.key} style={styles.row}>
            <Text style={styles.rowLabel}>{l.groupName ? `${l.groupName} · ` : ''}{l.itemName}{l.variantName ? ` — ${l.variantName}` : ''} × {l.qty}</Text>
            <Text style={styles.rowValue}>{formatINR(l.lineTotal)}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.row}><Text style={styles.rowLabel}>Saving</Text><Text style={styles.rowValue}>{order.savingLabel}</Text></View>
        {order.smallOrderFee > 0 ? <View style={styles.row}><Text style={styles.rowLabel}>Small-order fee</Text><Text style={styles.rowValue}>{formatINR(order.smallOrderFee)}</Text></View> : null}
        <View style={styles.row}><Text style={styles.bold}>Estimated total</Text><Text style={styles.bold}>{formatINR(order.estimatedTotal)}</Text></View>
        {order.finalTotal != null ? <View style={styles.row}><Text style={styles.bold}>Final bill (after counting)</Text><Text style={styles.bold}>{formatINR(order.finalTotal)}</Text></View> : null}
        <Text style={styles.note}>Pay by cash or UPI on delivery. No advance payment.</Text>
      </View>

      {config.finalBillApprovalRequired && order.finalTotal != null && order.finalBillApproved !== true ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Please approve your final bill</Text>
          <Text style={styles.muted}>Your clothes were counted at pickup. Final bill: {formatINR(order.finalTotal)}. Cleaning starts after your approval.</Text>
          <View style={{ marginTop: 10 }}><PrimaryButton label="Approve Final Bill" onPress={approveFinalBill} /></View>
        </View>
      ) : null}

      <Text style={styles.section}>Timeline</Text>
      <View style={styles.timelineCard}>
        {STATUS_FLOW.map((s, i) => {
          const done = order.status !== 'cancelled' && i < stepIndex;
          const current = order.status !== 'cancelled' && i === stepIndex;
          const entry = [...order.history].reverse().find((h) => h.status === s);
          const last = i === STATUS_FLOW.length - 1;
          return (
            <View key={s} style={styles.timelineRow}>
              <View style={styles.timelineRail}>
                <View style={[styles.dot, done && styles.dotDone, current && styles.dotCurrent]}>
                  <Text style={[styles.dotText, (done || current) && styles.dotTextActive]}>{done ? '✓' : i + 1}</Text>
                </View>
                {!last ? <View style={[styles.connector, done && styles.connectorDone]} /> : null}
              </View>
              <View style={styles.timelineBody}>
                <View style={styles.timelineTitleRow}>
                  <Text style={[styles.timelineText, current && styles.timelineCurrent, done && styles.timelineDone]}>{STATUS_WORDING[s]}</Text>
                  {current ? <View style={styles.currentChip}><Text style={styles.currentChipText}>Current step</Text></View> : null}
                </View>
                {entry ? <Text style={styles.timelineTime}>{formatStamp(entry.at)}{entry.note ? ` · ${entry.note}` : ''}</Text> : null}
              </View>
            </View>
          );
        })}
      </View>
      {order.status === 'cancelled' ? <Text style={styles.error}>This order was cancelled. Cancelled orders never use up a first-3-orders offer slot.</Text> : null}

      <View style={{ gap: 10, marginTop: 16 }}>
        <PrimaryButton label="Repeat This Order" onPress={repeat} />
        {canCustomerCancel(order) ? <PrimaryButton label="Cancel Order" onPress={cancel} /> : null}
      </View>
      {msg ? <Text style={styles.msg}>{msg}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, padding: 16, justifyContent: 'center' },
  code: { fontFamily: fonts.extraBold, fontSize: 26, color: theme.ink },
  status: { fontFamily: fonts.semiBold, fontSize: 15, color: theme.green, marginTop: 4 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: 4, lineHeight: 18 },
  card: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 16, marginTop: 14 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, color: theme.ink },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 },
  rowLabel: { fontFamily: fonts.regular, fontSize: 14, color: theme.ink, flex: 1 },
  rowValue: { fontFamily: fonts.medium, fontSize: 14, color: theme.ink },
  bold: { fontFamily: fonts.extraBold, fontSize: 15, color: theme.ink },
  divider: { height: 1, backgroundColor: theme.line, marginVertical: 8 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted, marginTop: 8 },
  section: { fontFamily: fonts.extraBold, fontSize: 17, color: theme.ink, marginTop: 20, marginBottom: 8 },
  timelineCard: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: theme.space.lg },
  timelineRow: { flexDirection: 'row', gap: 12 },
  timelineRail: { alignItems: 'center', width: 36 },
  dot: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1.5, borderColor: theme.line, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: theme.green, borderColor: theme.green },
  dotCurrent: { backgroundColor: theme.green, borderColor: theme.accent, borderWidth: 2.5 },
  dotText: { fontFamily: fonts.bold, fontSize: 13, color: theme.muted },
  dotTextActive: { color: '#fff' },
  connector: { width: 2, flex: 1, minHeight: 18, backgroundColor: theme.line, marginVertical: 4 },
  connectorDone: { backgroundColor: theme.green },
  timelineBody: { flex: 1, paddingBottom: 18 },
  timelineTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  timelineText: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted, flexShrink: 1 },
  timelineDone: { color: theme.ink, fontFamily: fonts.medium },
  timelineCurrent: { fontFamily: fonts.bold, color: theme.ink, fontSize: 15 },
  timelineTime: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted, marginTop: 3, lineHeight: 16 },
  currentChip: { backgroundColor: theme.cream, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  currentChipText: { fontFamily: fonts.bold, fontSize: 11, color: theme.green },
  error: { fontFamily: fonts.medium, fontSize: 14, color: '#B3261E', marginTop: 10 },
  msg: { fontFamily: fonts.medium, fontSize: 13, color: theme.green, marginTop: 12 },
});

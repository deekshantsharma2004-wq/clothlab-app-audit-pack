import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme, fonts } from '../../theme';
import { STATUS_FLOW, STATUS_WORDING, type Order, type OrderStatus } from '../../lib/orders';
import { formatINR } from '../../lib/pricing';
import { TIME_SLOTS, istDateISO } from '../../lib/slots';
import { services } from '../../data/catalogue';
import { EmptyNote, Panel, PanelHead, Pill, StageChips, formatStamp, maskPhone } from './shared';

// Dashboard home — Warm Boutique, sober by founder order: no giant zeros.
// Summary is plain lines; the pipeline is elegant stage chips with small
// counts; empty states say plainly what will appear here.
export function DashboardScreen({
  orders, onOpenOrders, onOpenOrder,
}: {
  orders: Order[];
  onOpenOrders: (stage?: OrderStatus) => void;
  onOpenOrder: (order: Order) => void;
}) {
  const today = istDateISO(new Date());
  const live = orders.filter((o) => o.status !== 'cancelled');
  const todays = live.filter((o) => o.pickupDate === today);
  const pendingPickups = live.filter((o) => o.status === 'new' || o.status === 'confirmed');
  const inCleaning = live.filter((o) => o.status === 'picked-up' || o.status === 'processing');
  const ready = live.filter((o) => o.status === 'ready' || o.status === 'out-for-delivery');

  const counts: Partial<Record<OrderStatus, number>> = {};
  for (const s of STATUS_FLOW) counts[s] = live.filter((o) => o.status === s).length;

  const slotCounts = TIME_SLOTS.map((slot) => ({
    slot,
    n: live.filter((o) => o.pickupDate === today && o.pickupSlot === slot).length,
  }));

  const revenueByService = services.map((sv) => {
    let value = 0;
    for (const o of live) {
      for (const l of o.lines) if (l.serviceSlug === sv.slug) value += l.lineTotal;
    }
    return { name: sv.name, value };
  });
  const hasRevenue = revenueByService.some((r) => r.value > 0);
  const recent = [...orders].slice(0, 5);

  const summaryLine = (label: string, n: number, emptyText: string) => (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{n > 0 ? String(n) : emptyText}</Text>
    </View>
  );

  return (
    <View>
      <Panel hero>
        <View style={styles.heroRow}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={styles.heroTitle}>Today at the lab</Text>
            <Text style={styles.heroSub}>Jaipur · within a 20 km radius of the city centre · Back in 24–48 hours</Text>
          </View>
          <Pill label={todays.length > 0 ? `${todays.length} pickup${todays.length === 1 ? '' : 's'} today` : 'No pickups today'} />
        </View>
        <View style={styles.summaryBox}>
          {summaryLine('Orders today', todays.length, 'None yet')}
          {summaryLine('Pending pickups', pendingPickups.length, 'None waiting')}
          {summaryLine('In cleaning', inCleaning.length, 'Nothing in cleaning')}
          {summaryLine('Ready to deliver', ready.length, 'Nothing ready yet')}
        </View>
      </Panel>

      <Panel>
        <PanelHead title="Order pipeline" aside="Every garment, stage by stage — tap a stage to see its orders" />
        <StageChips counts={counts} onPick={(s) => onOpenOrders(s)} />
        {live.length === 0 ? (
          <Text style={styles.note}>No orders yet — new bookings will appear here, stage by stage.</Text>
        ) : null}
      </Panel>

      <Panel>
        <PanelHead title="Today's pickup slots" aside="10 AM – 8 PM" />
        {slotCounts.map(({ slot, n }) => (
          <View key={slot} style={styles.rowLine}>
            <Text style={styles.rowLabel}>{slot}</Text>
            <Text style={styles.rowValue}>{n > 0 ? `${n} booking${n === 1 ? '' : 's'}` : 'No bookings'}</Text>
          </View>
        ))}
      </Panel>

      <Panel>
        <PanelHead title="Recent orders" aside="Latest first" />
        {recent.length === 0 ? (
          <EmptyNote title="No orders yet" body="Orders will appear here once customers book a pickup." />
        ) : (
          recent.map((o) => (
            <Pressable key={o.id} onPress={() => onOpenOrder(o)} accessibilityRole="button" style={({ pressed }) => [styles.orderRow, pressed && styles.pressed]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.orderTitle}>{o.code} · {formatINR(o.finalTotal ?? o.estimatedTotal)}</Text>
                <Text style={styles.muted}>{STATUS_WORDING[o.status]} · {maskPhone(o.customerPhone)} · {formatStamp(o.createdAt)}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))
        )}
        <Pressable onPress={() => onOpenOrders()} accessibilityRole="button" style={styles.textLink}>
          <Text style={styles.textLinkText}>Open Orders →</Text>
        </Pressable>
      </Panel>

      <Panel>
        <PanelHead title="Revenue by service" aside="6 services · 155 items" />
        {revenueByService.map((r) => (
          <View key={r.name} style={styles.rowLine}>
            <Text style={styles.rowLabel}>{r.name}</Text>
            <Text style={styles.rowValue}>{formatINR(r.value)}</Text>
          </View>
        ))}
        {!hasRevenue ? <Text style={styles.note}>Service-wise revenue starts at ₹0 — no orders have been placed yet.</Text> : null}
      </Panel>

      <Panel>
        <PanelHead title="Connect-ready checklist" />
        <Text style={styles.note}>Backend, payments and customer messaging are not connected yet. Nothing here is live until each step is connected and verified.</Text>
        <View style={styles.checkGrid}>
          {[
            ['Database', 'Pending — orders are not stored on a server yet'],
            ['Payments', 'Cash / UPI on delivery only — no online payment'],
            ['Support WhatsApp', 'Setup pending'],
            ['Admin login', 'Server login with 2FA at launch'],
          ].map(([b, s]) => (
            <View key={b} style={styles.checkCell}>
              <Text style={styles.checkTitle}>{b}</Text>
              <Text style={styles.muted}>{s}</Text>
            </View>
          ))}
        </View>
      </Panel>

      <Text style={styles.footer}>ClothLab Operations · Jaipur · Pilot local data — not connected to a live backend. Prices from the published catalogue.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.lg, alignItems: 'center', flexWrap: 'wrap' },
  heroTitle: { fontFamily: fonts.bold, fontSize: 17, color: theme.ink },
  heroSub: { fontFamily: fonts.regular, fontSize: 13.5, color: theme.muted, marginTop: 2 },
  summaryBox: { marginTop: theme.space.lg, borderTopWidth: 1, borderTopColor: theme.line },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.md, paddingVertical: 10, minHeight: 44, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.line },
  summaryLabel: { fontFamily: fonts.semiBold, fontSize: 14, color: theme.ink },
  summaryValue: { fontFamily: fonts.regular, fontSize: 13.5, color: theme.muted },
  rowLine: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.md, paddingVertical: 10, minHeight: 44, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.line },
  rowLabel: { fontFamily: fonts.regular, fontSize: 14, color: theme.ink, flex: 1 },
  rowValue: { fontFamily: fonts.semiBold, fontSize: 13.5, color: theme.ink },
  note: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: theme.space.md, lineHeight: 18 },
  muted: { fontFamily: fonts.regular, fontSize: 12.5, color: theme.muted, marginTop: 2, lineHeight: 17 },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, minHeight: 56, paddingVertical: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.line },
  orderTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: theme.ink },
  chevron: { fontFamily: fonts.bold, fontSize: 20, color: theme.muted },
  textLink: { minHeight: 44, justifyContent: 'center', marginTop: theme.space.sm },
  textLinkText: { fontFamily: fonts.bold, fontSize: 13.5, color: theme.green },
  checkGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm, marginTop: theme.space.md },
  checkCell: { borderWidth: 1, borderColor: theme.line, borderRadius: theme.radiusSm, padding: theme.space.md, minWidth: 220, flexGrow: 1, flexBasis: '45%' },
  checkTitle: { fontFamily: fonts.bold, fontSize: 13.5, color: theme.ink, marginBottom: 2 },
  footer: { fontFamily: fonts.regular, fontSize: 12.5, color: theme.muted, marginBottom: theme.space.lg, lineHeight: 17 },
  pressed: { transform: [{ scale: 0.97 }] },
});

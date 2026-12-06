import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme, fonts } from '../../theme';
import type { Order } from '../../lib/orders';
import { formatINR } from '../../lib/pricing';
import { EmptyNote, Panel, PanelHead, STAGE_SHORT, formatStamp, maskPhone } from './shared';

// Invoices = bills from real local orders. Payment is Cash / UPI on
// delivery only — no online payment exists, and none is implied.
export function InvoicesScreen({ orders, onOpenOrder }: { orders: Order[]; onOpenOrder: (o: Order) => void }) {
  const billed = orders.filter((o) => o.status !== 'cancelled');
  const deliveredTotal = billed
    .filter((o) => o.status === 'delivered')
    .reduce((sum, o) => sum + (o.finalTotal ?? o.estimatedTotal), 0);
  const awaitingTotal = billed
    .filter((o) => o.status !== 'delivered')
    .reduce((sum, o) => sum + (o.finalTotal ?? o.estimatedTotal), 0);

  return (
    <View>
      <Panel>
        <PanelHead title="Invoices" aside="Cash / UPI on delivery" />
        {billed.length === 0 ? (
          <EmptyNote title="No invoices yet" body="Bills will appear here once customers book. Payment is collected as Cash or UPI on delivery." />
        ) : (
          <>
            <View style={styles.totalsRow}>
              <View style={styles.totalCell}>
                <Text style={styles.totalLabel}>Collected (delivered)</Text>
                <Text style={styles.totalValue}>{formatINR(deliveredTotal)}</Text>
              </View>
              <View style={styles.totalCell}>
                <Text style={styles.totalLabel}>To collect on delivery</Text>
                <Text style={styles.totalValue}>{formatINR(awaitingTotal)}</Text>
              </View>
            </View>
            {billed.map((o) => (
              <Pressable key={o.id} onPress={() => onOpenOrder(o)} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle}>{o.code} · {formatINR(o.finalTotal ?? o.estimatedTotal)}{o.finalTotal == null ? ' (estimate)' : ''}</Text>
                  <Text style={styles.muted}>{o.customerName || 'Customer'} · {maskPhone(o.customerPhone)} · {formatStamp(o.createdAt)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.stage}>{STAGE_SHORT[o.status]}</Text>
                  <Text style={styles.muted}>{o.paymentMethod === 'upi-on-delivery' ? 'UPI on delivery' : 'Cash on delivery'}</Text>
                </View>
              </Pressable>
            ))}
          </>
        )}
      </Panel>

      <Panel>
        <PanelHead title="Final bill rule" />
        <Text style={styles.line}>The customer sees an estimate at booking. The final bill is set by operations after pickup and counting, with a reason recorded. It can only be set while the order is “Pickup scheduled” or “Picked up &amp; counted”, and it locks once the order moves ahead.</Text>
        <Text style={[styles.line, { marginTop: theme.space.sm }]}>Whether the customer must approve the final bill before cleaning starts is a founder decision still pending — the toggle for it lives in Manage → Feature Toggles and is currently off.</Text>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  totalsRow: { flexDirection: 'row', gap: theme.space.sm, flexWrap: 'wrap', marginBottom: theme.space.md },
  totalCell: { borderWidth: 1, borderColor: theme.line, borderRadius: theme.radiusSm, padding: theme.space.md, flexGrow: 1, flexBasis: '45%', minWidth: 200 },
  totalLabel: { fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 0.6, textTransform: 'uppercase', color: theme.muted },
  totalValue: { fontFamily: fonts.extraBold, fontSize: 22, color: theme.ink, marginTop: 4 },
  row: { flexDirection: 'row', gap: theme.space.md, alignItems: 'center', minHeight: 60, paddingVertical: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.line },
  rowTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: theme.ink },
  stage: { fontFamily: fonts.bold, fontSize: 12.5, color: theme.green },
  muted: { fontFamily: fonts.regular, fontSize: 12.5, color: theme.muted, marginTop: 2, lineHeight: 17 },
  line: { fontFamily: fonts.regular, fontSize: 13.5, color: theme.ink, lineHeight: 19 },
  pressed: { transform: [{ scale: 0.97 }] },
});

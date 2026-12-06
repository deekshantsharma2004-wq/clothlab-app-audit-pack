import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme, fonts } from '../../theme';
import type { Order } from '../../lib/orders';
import type { Profile } from '../../lib/store';
import { formatINR } from '../../lib/pricing';
import { AdminButton, EmptyNote, Panel, PanelHead, formatStamp, maskPhone } from './shared';

// Contacts come only from real local data: saved profiles + the customers
// on real orders. Phones stay masked in this list (H-11); the full number
// is visible inside a single order for pickup calls.
export function ContactsScreen({
  orders, profiles, search, onExportCsv, onFindOrders,
}: {
  orders: Order[];
  profiles: Profile[];
  search: string;
  onExportCsv: () => void;
  onFindOrders: (phone: string) => void;
}) {
  const byPhone = new Map<string, { name: string; phone: string; orderCount: number; lastAt: string; spent: number }>();
  for (const p of profiles) {
    if (p.phone === 'deleted') continue;
    byPhone.set(p.phone, { name: p.name || 'Customer', phone: p.phone, orderCount: 0, lastAt: p.createdAt, spent: 0 });
  }
  for (const o of orders) {
    if (o.customerPhone === 'deleted') continue;
    const cur = byPhone.get(o.customerPhone) ?? { name: o.customerName || 'Customer', phone: o.customerPhone, orderCount: 0, lastAt: o.createdAt, spent: 0 };
    cur.orderCount += 1;
    if (o.createdAt > cur.lastAt) cur.lastAt = o.createdAt;
    if (o.status === 'delivered') cur.spent += o.finalTotal ?? o.estimatedTotal;
    if (!cur.name || cur.name === 'Customer') cur.name = o.customerName || cur.name;
    byPhone.set(o.customerPhone, cur);
  }
  const all = [...byPhone.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  const q = search.trim().toLowerCase();
  const list = q
    ? all.filter((c) => c.name.toLowerCase().includes(q) || c.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || q))
    : all;

  return (
    <View>
      <Panel>
        <PanelHead title="Contacts" aside={`${all.length} customers · from real bookings`} />
        {list.length === 0 ? (
          <EmptyNote title="No customers yet" body="Customers will appear here once they book a pickup. No contacts are added by hand." />
        ) : (
          list.map((c) => (
            <Pressable key={c.phone} onPress={() => onFindOrders(c.phone)} accessibilityRole="button" accessibilityLabel={`See orders for ${c.name}`} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{(c.name || 'C').slice(0, 1).toUpperCase()}</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowTitle}>{c.name}</Text>
                <Text style={styles.muted}>{maskPhone(c.phone)} · {c.orderCount} order{c.orderCount === 1 ? '' : 's'} · last {formatStamp(c.lastAt)}</Text>
              </View>
              <Text style={styles.spent}>{c.spent > 0 ? formatINR(c.spent) : '—'}</Text>
            </Pressable>
          ))
        )}
      </Panel>

      <Panel>
        <PanelHead title="Export" />
        <Text style={styles.line}>Download the customer list as CSV. Exports are audit-logged and shared as a file — customer phones are never dumped on screen.</Text>
        <View style={{ marginTop: theme.space.md }}>
          <AdminButton label="Export Customers (CSV)" onPress={onExportCsv} />
        </View>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, minHeight: 60, paddingVertical: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.line },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.green, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.extraBold, fontSize: 15, color: '#FFFFFF' },
  rowTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: theme.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12.5, color: theme.muted, marginTop: 2, lineHeight: 17 },
  spent: { fontFamily: fonts.semiBold, fontSize: 13.5, color: theme.ink },
  line: { fontFamily: fonts.regular, fontSize: 13.5, color: theme.ink, lineHeight: 19 },
  pressed: { transform: [{ scale: 0.97 }] },
});

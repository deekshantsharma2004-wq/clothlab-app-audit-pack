import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { theme, fonts } from '../../theme';
import { STATUS_FLOW, STATUS_WORDING, type Order, type OrderStatus } from '../../lib/orders';
import { formatINR } from '../../lib/pricing';
import {
  AdminButton, EmptyNote, Panel, PanelHead, Pill, STAGE_SHORT, StageChips,
  formatStamp, maskPhone, parseStrictInt, stageIndex,
} from './shared';

export type OrderActions = {
  accept: (o: Order) => Promise<void>;
  reject: (o: Order, reason: string) => Promise<void>;
  advance: (o: Order, to: OrderStatus) => Promise<void>;
  saveFinalBill: (o: Order, amount: number, reason: string) => Promise<void>;
  assignPartner: (o: Order) => Promise<void>;
};

function paymentLabel(m: Order['paymentMethod']): string {
  return m === 'upi-on-delivery' ? 'UPI on delivery' : 'Cash on delivery';
}

function OrderDetail({
  order, actions, msg, onBack,
}: {
  order: Order;
  actions: OrderActions;
  msg: string;
  onBack: () => void;
}) {
  const [finalBill, setFinalBill] = useState(order.finalTotal != null ? String(order.finalTotal) : '');
  const [billReason, setBillReason] = useState('');
  const [confirming, setConfirming] = useState<'accept' | 'reject' | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [localMsg, setLocalMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const linesTotal = order.lines.reduce((sum, l) => sum + l.lineTotal, 0);
  const billEditable = order.status === 'confirmed' || order.status === 'picked-up';
  const idx = stageIndex(order.status);
  const next = idx >= 0 && idx < STATUS_FLOW.length - 1 ? STATUS_FLOW[idx + 1] : null;
  const cancelled = order.status === 'cancelled';

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); setConfirming(null); }
  };

  // Final bill guardrails (H-08): editable only while confirmed/picked-up,
  // strict integer, above ₹0 and at most 3× the recomputed lines total
  // (typing-error bound), reason required, locked once delivered/cancelled.
  const onSaveBill = async () => {
    if (!billEditable) { setLocalMsg('Final bill can only be set while the order is confirmed or picked up.'); return; }
    const v = parseStrictInt(finalBill);
    if (v === null) { setLocalMsg('Enter the final bill as a whole number (digits only).'); return; }
    if (v <= 0) { setLocalMsg('Final bill must be above ₹0.'); return; }
    const bound = linesTotal * 3;
    if (v > bound) { setLocalMsg(`Final bill looks too high — it must be at most 3× the counted lines total (${formatINR(bound)}). Check the amount.`); return; }
    if (!billReason.trim()) { setLocalMsg('Add a short reason for this final bill (for example: counted 12 pieces at pickup).'); return; }
    setLocalMsg('');
    await run(async () => { await actions.saveFinalBill(order, v, billReason.trim()); setBillReason(''); });
  };

  return (
    <View>
      <Pressable onPress={onBack} accessibilityRole="button" style={styles.backBtn}>
        <Text style={styles.backText}>‹ Back to orders</Text>
      </Pressable>

      <Panel>
        <View style={styles.detailHead}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.detailTitle}>{order.code}</Text>
            <Text style={styles.muted}>Placed {formatStamp(order.createdAt)} · {paymentLabel(order.paymentMethod)}</Text>
          </View>
          <Pill label={STAGE_SHORT[order.status]} tone={cancelled ? 'warn' : 'green'} />
        </View>
        {msg ? <Text style={styles.msg}>{msg}</Text> : null}
        {localMsg ? <Text style={styles.msg}>{localMsg}</Text> : null}

        <Text style={styles.blockTitle}>Customer</Text>
        <Text style={styles.line}><Text style={styles.lineBold}>{order.customerName || 'Customer'}</Text></Text>
        <Text style={styles.line}>Phone: +91 {order.customerPhone} (call to confirm pickup)</Text>
        <Text style={styles.line}>{order.address}{order.pin ? ` · PIN ${order.pin}` : ''}</Text>
        <Text style={styles.line}>Pickup: {order.pickupDate} · {order.pickupSlot}</Text>
        <Text style={styles.line}>Partner: {order.partnerId ? order.partnerId : 'Not assigned'}</Text>

        <Text style={styles.blockTitle}>Items</Text>
        {order.lines.map((l) => (
          <View key={l.key} style={styles.itemRow}>
            <Text style={[styles.line, { flex: 1 }]}>
              {l.serviceName} · {l.groupName ? `${l.groupName} · ` : ''}{l.itemName}{l.variantName ? ` — ${l.variantName}` : ''} × {l.qty}
            </Text>
            <Text style={styles.lineBold}>{formatINR(l.lineTotal)}</Text>
          </View>
        ))}
        <View style={styles.billBox}>
          <View style={styles.itemRow}><Text style={styles.line}>Counted lines total</Text><Text style={styles.lineBold}>{formatINR(linesTotal)}</Text></View>
          <View style={styles.itemRow}><Text style={styles.line}>Estimated total</Text><Text style={styles.lineBold}>{formatINR(order.estimatedTotal)}</Text></View>
          <View style={styles.itemRow}><Text style={styles.line}>Saving</Text><Text style={styles.line}>{order.savingLabel}</Text></View>
          {order.promoCode ? <View style={styles.itemRow}><Text style={styles.line}>Promo</Text><Text style={styles.line}>{order.promoCode}</Text></View> : null}
          <View style={styles.itemRow}><Text style={styles.line}>Final bill</Text><Text style={styles.lineBold}>{order.finalTotal != null ? formatINR(order.finalTotal) : 'Not set yet'}</Text></View>
        </View>
      </Panel>

      <Panel>
        <PanelHead title="Order progress" aside="7 stages" />
        {cancelled ? (
          <Text style={styles.line}>{STATUS_WORDING.cancelled}</Text>
        ) : (
          STATUS_FLOW.map((s, i) => {
            const done = i < idx;
            const current = i === idx;
            const hist = [...order.history].reverse().find((h) => h.status === s);
            return (
              <View key={s} style={styles.timelineRow}>
                <View style={[styles.timelineDot, done && styles.timelineDotDone, current && styles.timelineDotCurrent]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.timelineTitle, current && styles.timelineTitleCurrent]}>{STAGE_SHORT[s]}{current ? ' — current stage' : ''}</Text>
                  <Text style={styles.muted}>{STATUS_WORDING[s]}{hist ? ` · ${formatStamp(hist.at)}${hist.note ? ` · ${hist.note}` : ''}` : ''}</Text>
                </View>
              </View>
            );
          })
        )}
      </Panel>

      {!cancelled && order.status !== 'delivered' ? (
        <Panel>
          <PanelHead title="Actions" />
          {order.status === 'new' ? (
            confirming === 'accept' ? (
              <View style={styles.confirmBox}>
                <Text style={styles.lineBold}>Accept this order and schedule the pickup?</Text>
                <Text style={styles.muted}>The customer will see “Pickup scheduled”.</Text>
                <View style={styles.btnRow}>
                  <View style={{ flex: 1 }}><AdminButton label="Yes, accept order" disabled={busy} onPress={() => run(() => actions.accept(order))} /></View>
                  <View style={{ flex: 1 }}><AdminButton label="Not now" kind="quiet" disabled={busy} onPress={() => setConfirming(null)} /></View>
                </View>
              </View>
            ) : confirming === 'reject' ? (
              <View style={styles.confirmBox}>
                <Text style={styles.lineBold}>Reject this order?</Text>
                <Text style={styles.muted}>The order will be cancelled. This cannot be undone. The reason is saved in the order history and audit log.</Text>
                <TextInput
                  value={rejectReason}
                  onChangeText={setRejectReason}
                  placeholder="Reason (required) — e.g. address outside service area"
                  placeholderTextColor={theme.muted}
                  style={styles.input}
                />
                <View style={styles.btnRow}>
                  <View style={{ flex: 1 }}><AdminButton label="Yes, reject order" kind="danger" disabled={busy || !rejectReason.trim()} onPress={() => run(async () => { await actions.reject(order, rejectReason.trim()); setRejectReason(''); })} /></View>
                  <View style={{ flex: 1 }}><AdminButton label="Keep order" kind="quiet" disabled={busy} onPress={() => { setConfirming(null); setRejectReason(''); }} /></View>
                </View>
              </View>
            ) : (
              <View style={styles.btnRow}>
                <View style={{ flex: 1 }}><AdminButton label="Accept Order" onPress={() => setConfirming('accept')} /></View>
                <View style={{ flex: 1 }}><AdminButton label="Reject Order" kind="danger" onPress={() => setConfirming('reject')} /></View>
              </View>
            )
          ) : null}

          {billEditable ? (
            <View style={{ marginTop: theme.space.md }}>
              <Text style={styles.blockTitle}>Final bill after counting</Text>
              <TextInput value={finalBill} onChangeText={setFinalBill} placeholder="Final bill after counting (₹)" placeholderTextColor={theme.muted} keyboardType="number-pad" style={styles.input} />
              <TextInput value={billReason} onChangeText={setBillReason} placeholder="Reason (required) — e.g. counted 12 pieces" placeholderTextColor={theme.muted} style={styles.input} />
              <Text style={styles.muted}>Whole rupees only, above ₹0, at most 3× the counted lines total ({formatINR(linesTotal * 3)}).</Text>
              <View style={{ marginTop: theme.space.sm }}>
                <AdminButton label="Save Final Bill (Picked & Counted)" disabled={busy} onPress={onSaveBill} />
              </View>
            </View>
          ) : (
            <Text style={[styles.muted, { marginTop: theme.space.md }]}>
              {order.finalTotal != null ? `Final bill: ${formatINR(order.finalTotal)} · ` : ''}Final bill is locked at this stage ({STAGE_SHORT[order.status]}).
            </Text>
          )}

          <View style={[styles.btnRow, { marginTop: theme.space.md }]}>
            {next && order.status !== 'new' ? (
              <View style={{ flex: 1 }}><AdminButton label={`Move to: ${STAGE_SHORT[next]}`} kind="quiet" disabled={busy} onPress={() => run(() => actions.advance(order, next))} /></View>
            ) : null}
            <View style={{ flex: 1 }}><AdminButton label="Assign to Partner (Pilot)" kind="quiet" disabled={busy} onPress={() => run(() => actions.assignPartner(order))} /></View>
          </View>
        </Panel>
      ) : null}
    </View>
  );
}

export function OrdersScreen({
  orders, search, stageFilter, onStageFilter, selected, onSelect, actions, msg,
}: {
  orders: Order[];
  search: string;
  stageFilter: OrderStatus | null;
  onStageFilter: (s: OrderStatus | null) => void;
  selected: Order | null;
  onSelect: (o: Order | null) => void;
  actions: OrderActions;
  msg: string;
}) {
  if (selected) {
    const fresh = orders.find((o) => o.id === selected.id) ?? selected;
    return <OrderDetail key={fresh.id + fresh.status + String(fresh.finalTotal)} order={fresh} actions={actions} msg={msg} onBack={() => onSelect(null)} />;
  }

  const q = search.trim().toLowerCase();
  const counts: Partial<Record<OrderStatus, number>> = {};
  for (const s of STATUS_FLOW) counts[s] = orders.filter((o) => o.status === s).length;

  const filtered = orders.filter((o) => {
    if (stageFilter && o.status !== stageFilter) return false;
    if (!q) return true;
    return (
      o.code.toLowerCase().includes(q) ||
      (o.customerName || '').toLowerCase().includes(q) ||
      o.customerPhone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || q)
    );
  });

  return (
    <View>
      <Panel>
        <PanelHead title="Orders inbox" aside={`${orders.length} order${orders.length === 1 ? '' : 's'} · pilot local data`} />
        <StageChips counts={counts} active={stageFilter} onPick={(s) => onStageFilter(stageFilter === s ? null : s)} />
        {stageFilter ? (
          <Pressable onPress={() => onStageFilter(null)} accessibilityRole="button" style={styles.clearFilter}>
            <Text style={styles.clearFilterText}>Showing: {STAGE_SHORT[stageFilter]} — tap to show all</Text>
          </Pressable>
        ) : null}
        {msg ? <Text style={styles.msg}>{msg}</Text> : null}
        <View style={{ marginTop: theme.space.md }}>
          {filtered.length === 0 ? (
            <EmptyNote
              title={orders.length === 0 ? 'No orders yet' : 'No matching orders'}
              body={orders.length === 0
                ? 'New customer bookings will appear here for accept, counting and delivery tracking.'
                : 'Try a different stage or clear the search.'}
            />
          ) : (
            filtered.map((o) => (
              <Pressable key={o.id} onPress={() => onSelect(o)} accessibilityRole="button" style={({ pressed }) => [styles.orderCard, pressed && styles.pressed]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.orderTitle}>{o.code} · {formatINR(o.finalTotal ?? o.estimatedTotal)}</Text>
                  <Text style={styles.muted}>{o.customerName || 'Customer'} · {maskPhone(o.customerPhone)}</Text>
                  <Text style={styles.muted}>{STATUS_WORDING[o.status]} · Pickup {o.pickupDate} {o.pickupSlot}</Text>
                </View>
                {o.status === 'new' ? <Pill label="Needs accept" tone="warn" /> : null}
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            ))
          )}
        </View>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  backBtn: { minHeight: 44, justifyContent: 'center', marginBottom: theme.space.sm },
  backText: { fontFamily: fonts.bold, fontSize: 14.5, color: theme.green },
  detailHead: { flexDirection: 'row', gap: theme.space.md, alignItems: 'flex-start', flexWrap: 'wrap' },
  detailTitle: { fontFamily: fonts.extraBold, fontSize: 22, color: theme.ink, letterSpacing: -0.4 },
  blockTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: theme.ink, marginTop: theme.space.lg, marginBottom: theme.space.sm },
  line: { fontFamily: fonts.regular, fontSize: 13.5, color: theme.ink, lineHeight: 19 },
  lineBold: { fontFamily: fonts.bold, fontSize: 13.5, color: theme.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12.5, color: theme.muted, marginTop: 2, lineHeight: 17 },
  msg: { fontFamily: fonts.medium, fontSize: 13, color: theme.green, marginTop: theme.space.sm, lineHeight: 18 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.md, paddingVertical: 6, minHeight: 36, alignItems: 'center' },
  billBox: { borderTopWidth: 1, borderTopColor: theme.line, marginTop: theme.space.sm, paddingTop: theme.space.sm },
  timelineRow: { flexDirection: 'row', gap: theme.space.md, paddingVertical: theme.space.sm, minHeight: 44 },
  timelineDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: theme.line, backgroundColor: '#FFFFFF', marginTop: 3 },
  timelineDotDone: { backgroundColor: theme.green, borderColor: theme.green },
  timelineDotCurrent: { borderColor: theme.accent, backgroundColor: theme.accent },
  timelineTitle: { fontFamily: fonts.semiBold, fontSize: 14, color: theme.ink },
  timelineTitleCurrent: { fontFamily: fonts.bold },
  confirmBox: { borderWidth: 1, borderColor: theme.line, borderRadius: theme.radiusSm, padding: theme.space.lg, backgroundColor: theme.cream },
  btnRow: { flexDirection: 'row', gap: theme.space.sm, flexWrap: 'wrap', marginTop: theme.space.md },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.line, borderRadius: theme.radiusSm, paddingHorizontal: 14, minHeight: 52, fontFamily: fonts.regular, fontSize: 16, color: theme.ink, marginTop: theme.space.sm },
  clearFilter: { minHeight: 44, justifyContent: 'center', marginTop: theme.space.sm },
  clearFilterText: { fontFamily: fonts.bold, fontSize: 13, color: theme.green },
  orderCard: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, minHeight: 64, paddingVertical: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.line },
  orderTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: theme.ink },
  chevron: { fontFamily: fonts.bold, fontSize: 20, color: theme.muted },
  pressed: { transform: [{ scale: 0.97 }] },
});

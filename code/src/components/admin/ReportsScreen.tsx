import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme, fonts } from '../../theme';
import { STATUS_FLOW, type Order } from '../../lib/orders';
import { formatINR } from '../../lib/pricing';
import { services } from '../../data/catalogue';
import { EmptyNote, Panel, PanelHead, STAGE_SHORT } from './shared';

// Reports are computed only from real local orders. With no orders the
// honest state is an empty panel — never invented numbers or charts.
export function ReportsScreen({ orders }: { orders: Order[] }) {
  const live = orders.filter((o) => o.status !== 'cancelled');
  const delivered = live.filter((o) => o.status === 'delivered');
  const cancelled = orders.filter((o) => o.status === 'cancelled');
  const collected = delivered.reduce((s, o) => s + (o.finalTotal ?? o.estimatedTotal), 0);
  const inProgressValue = live.filter((o) => o.status !== 'delivered').reduce((s, o) => s + (o.finalTotal ?? o.estimatedTotal), 0);
  const pieces = live.reduce((s, o) => s + o.lines.reduce((n, l) => n + l.qty, 0), 0);

  const byService = services.map((sv) => {
    let value = 0; let qty = 0;
    for (const o of live) for (const l of o.lines) if (l.serviceSlug === sv.slug) { value += l.lineTotal; qty += l.qty; }
    return { name: sv.name, value, qty };
  });
  const maxService = Math.max(1, ...byService.map((r) => r.value));

  const last7: { label: string; n: number }[] = [];
  for (let d = 6; d >= 0; d--) {
    const day = new Date(); day.setDate(day.getDate() - d);
    const iso = day.toISOString().slice(0, 10);
    last7.push({
      label: day.toLocaleDateString('en-IN', { weekday: 'short' }),
      n: orders.filter((o) => o.createdAt.slice(0, 10) === iso).length,
    });
  }
  const maxDay = Math.max(1, ...last7.map((d) => d.n));
  const hasData = orders.length > 0;

  return (
    <View>
      <Panel>
        <PanelHead title="Summary" aside="From real local orders only" />
        {!hasData ? (
          <EmptyNote title="No data yet" body="Reports will build here once customers start booking. Nothing is estimated or invented." />
        ) : (
          <>
            <View style={styles.grid}>
              {[
                ['Total orders', String(orders.length)],
                ['Delivered', String(delivered.length)],
                ['Cancelled', String(cancelled.length)],
                ['Pieces handled', String(pieces)],
                ['Collected (delivered)', formatINR(collected)],
                ['In progress value', formatINR(inProgressValue)],
              ].map(([label, value]) => (
                <View key={label} style={styles.cell}>
                  <Text style={styles.cellLabel}>{label}</Text>
                  <Text style={styles.cellValue}>{value}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </Panel>

      <Panel>
        <PanelHead title="Orders this week" aside="Last 7 days" />
        {!hasData ? (
          <View style={styles.chartEmpty}>
            <Text style={styles.chartTitle}>No data yet</Text>
            <Text style={styles.muted}>Orders will chart here once customers start booking.</Text>
          </View>
        ) : (
          <View style={styles.bars}>
            {last7.map((d) => (
              <View key={d.label} style={styles.barCol}>
                <Text style={styles.barN}>{d.n > 0 ? d.n : ''}</Text>
                <View style={[styles.bar, { height: Math.max(4, Math.round((d.n / maxDay) * 110)) }]} />
                <Text style={styles.barLabel}>{d.label}</Text>
              </View>
            ))}
          </View>
        )}
      </Panel>

      <Panel>
        <PanelHead title="Revenue by service" aside="Counted lines value, before savings" />
        {byService.map((r) => (
          <View key={r.name} style={styles.svcRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.rowTitle}>{r.name}</Text>
              <Text style={styles.muted}>{r.qty > 0 ? `${r.qty} pieces` : 'No pieces yet'}</Text>
              <View style={styles.track}><View style={[styles.fill, { width: `${Math.round((r.value / maxService) * 100)}%` }]} /></View>
            </View>
            <Text style={styles.svcValue}>{formatINR(r.value)}</Text>
          </View>
        ))}
        {!hasData ? <Text style={styles.note}>Service-wise revenue starts at ₹0 — no orders have been placed yet.</Text> : null}
      </Panel>

      <Panel>
        <PanelHead title="Orders by stage" aside="7 stages" />
        {STATUS_FLOW.map((s) => (
          <View key={s} style={styles.stageRow}>
            <Text style={styles.rowTitle}>{STAGE_SHORT[s]}</Text>
            <Text style={styles.svcValue}>{live.filter((o) => o.status === s).length}</Text>
          </View>
        ))}
        <View style={styles.stageRow}>
          <Text style={styles.rowTitle}>Cancelled</Text>
          <Text style={styles.svcValue}>{cancelled.length}</Text>
        </View>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  cell: { borderWidth: 1, borderColor: theme.line, borderRadius: theme.radiusSm, padding: theme.space.md, flexGrow: 1, flexBasis: '30%', minWidth: 160 },
  cellLabel: { fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 0.6, textTransform: 'uppercase', color: theme.muted },
  cellValue: { fontFamily: fonts.extraBold, fontSize: 22, color: theme.ink, marginTop: 4 },
  chartEmpty: { height: 180, borderWidth: 1, borderColor: theme.line, borderStyle: 'dashed', borderRadius: theme.radius, alignItems: 'center', justifyContent: 'center', padding: theme.space.lg },
  chartTitle: { fontFamily: fonts.bold, fontSize: 16, color: theme.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12.5, color: theme.muted, marginTop: 2, lineHeight: 17 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.space.sm, height: 170, paddingTop: theme.space.md },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  barN: { fontFamily: fonts.bold, fontSize: 12, color: theme.ink, minHeight: 16 },
  bar: { width: '70%', maxWidth: 44, backgroundColor: theme.green, borderRadius: 6 },
  barLabel: { fontFamily: fonts.regular, fontSize: 11.5, color: theme.muted, marginTop: 6 },
  svcRow: { flexDirection: 'row', gap: theme.space.md, alignItems: 'flex-start', paddingVertical: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.line, minHeight: 56 },
  rowTitle: { fontFamily: fonts.semiBold, fontSize: 14, color: theme.ink },
  track: { height: 6, backgroundColor: theme.line, borderRadius: 3, marginTop: 6, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: theme.accent, borderRadius: 3 },
  svcValue: { fontFamily: fonts.bold, fontSize: 14, color: theme.ink },
  stageRow: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.md, paddingVertical: 10, minHeight: 44, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.line },
  note: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: theme.space.md, lineHeight: 18 },
});

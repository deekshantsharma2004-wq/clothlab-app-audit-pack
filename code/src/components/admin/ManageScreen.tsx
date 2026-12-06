import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { theme, fonts } from '../../theme';
import type { AuditEntry } from '../../lib/store';
import type { Order } from '../../lib/orders';
import type { AppToggles } from '../settings';
import { formatINR } from '../../lib/pricing';
import { TIME_SLOTS, istDateISO } from '../../lib/slots';
import { services, catalogue } from '../../data/catalogue';
import type { ManageSub } from './AdminShell';
import {
  AdminButton, CareLabelCard, EmptyNote, Panel, PanelHead, Pill,
  DATE_RE, formatStamp, parseStrictInt, type PromoRow,
} from './shared';

const SUBS: { key: ManageSub; label: string }[] = [
  { key: 'prices', label: 'Price List' },
  { key: 'slots', label: 'Pickup Slots' },
  { key: 'promos', label: 'Promo Codes' },
  { key: 'toggles', label: 'Feature Toggles' },
  { key: 'audit', label: 'Audit Log' },
];

function PriceList({ search }: { search: string }) {
  const [serviceSlug, setServiceSlug] = useState<string | null>(null);
  const q = search.trim().toLowerCase();
  const shown = services.filter((s) => !serviceSlug || s.slug === serviceSlug);
  const totalItems = catalogue.meta.itemCount;

  return (
    <View>
      <View style={styles.filterRow}>
        <Pressable onPress={() => setServiceSlug(null)} accessibilityRole="button" style={({ pressed }) => [styles.filterChip, !serviceSlug && styles.filterChipActive, pressed && styles.pressed]}>
          <Text style={[styles.filterText, !serviceSlug && styles.filterTextActive]}>All services</Text>
        </Pressable>
        {services.map((s) => (
          <Pressable key={s.slug} onPress={() => setServiceSlug(serviceSlug === s.slug ? null : s.slug)} accessibilityRole="button" style={({ pressed }) => [styles.filterChip, serviceSlug === s.slug && styles.filterChipActive, pressed && styles.pressed]}>
            <Text style={[styles.filterText, serviceSlug === s.slug && styles.filterTextActive]}>{s.name}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.note}>Published catalogue: {catalogue.meta.serviceCount} services · {totalItems} items. Prices are locked — they change only through the catalogue source, never from this screen.</Text>
      {shown.map((sv) => {
        const items = sv.items.filter((it) => !q || it.name.toLowerCase().includes(q) || (it.group ?? '').toLowerCase().includes(q));
        if (q && items.length === 0) return null;
        return (
          <CareLabelCard key={sv.slug}>
            <View style={styles.svcHead}>
              <Text style={styles.svcName}>{sv.name}</Text>
              <Pill label={`From ${formatINR(sv.priceFrom)}`} />
            </View>
            {sv.tagline ? <Text style={styles.muted}>{sv.tagline}</Text> : null}
            <View style={{ marginTop: theme.space.sm }}>
              {items.map((it) => (
                <View key={`${it.group ?? ''}|${it.name}`}>
                  {it.variants.length === 0 ? (
                    <View style={styles.priceRow}>
                      <Text style={[styles.line, { flex: 1 }]}>{it.group ? `${it.group} · ` : ''}{it.name}</Text>
                      <Text style={styles.price}>{formatINR(it.price)} <Text style={styles.unit}>{it.unit ?? sv.unit}</Text></Text>
                    </View>
                  ) : (
                    it.variants.map((v) => (
                      <View key={`${it.name}|${v.name}`} style={styles.priceRow}>
                        <Text style={[styles.line, { flex: 1 }]}>{it.group ? `${it.group} · ` : ''}{it.name} — {v.name}</Text>
                        <Text style={styles.price}>{formatINR(v.price)} <Text style={styles.unit}>{it.unit ?? sv.unit}</Text></Text>
                      </View>
                    ))
                  )}
                </View>
              ))}
            </View>
            <Text style={styles.note}>{items.length} of {sv.items.length} items shown{sv.slug === 'dry-cleaning' ? ' — full list in the customer app' : ''}.</Text>
          </CareLabelCard>
        );
      })}
      {q && shown.every((sv) => sv.items.every((it) => !it.name.toLowerCase().includes(q))) ? (
        <EmptyNote title="No matching items" body="Try a different item name, or clear the search." />
      ) : null}
    </View>
  );
}

function Slots({ orders }: { orders: Order[] }) {
  const today = istDateISO(new Date());
  const live = orders.filter((o) => o.status !== 'cancelled');
  const upcoming = live.filter((o) => o.pickupDate >= today && (o.status === 'new' || o.status === 'confirmed'));
  return (
    <Panel>
      <PanelHead title="Pickup slots" aside="Five 2-hour windows · 10 AM – 8 PM" />
      {TIME_SLOTS.map((slot) => {
        const n = live.filter((o) => o.pickupDate === today && o.pickupSlot === slot).length;
        return (
          <View key={slot} style={styles.rowLine}>
            <Text style={styles.rowLabel}>{slot}</Text>
            <Text style={styles.rowValue}>{n > 0 ? `${n} booking${n === 1 ? '' : 's'} today` : 'No bookings today'}</Text>
          </View>
        );
      })}
      <Text style={styles.note}>Slots are booked at least 60 minutes ahead, up to 4 days ahead. Slot timings are locked in the booking rules.</Text>
      <Text style={[styles.blockTitle, { marginTop: theme.space.lg }]}>Upcoming pickups</Text>
      {upcoming.length === 0 ? (
        <EmptyNote title="No upcoming pickups" body="Accepted pickups will list here by date and slot." />
      ) : (
        [...upcoming].sort((a, b) => `${a.pickupDate}${a.pickupSlot}`.localeCompare(`${b.pickupDate}${b.pickupSlot}`)).map((o) => (
          <View key={o.id} style={styles.rowLine}>
            <Text style={styles.rowLabel}>{o.code} · {o.customerName || 'Customer'}</Text>
            <Text style={styles.rowValue}>{o.pickupDate} · {o.pickupSlot}</Text>
          </View>
        ))
      )}
    </Panel>
  );
}

function Promos({
  promos, onAdd, onToggle, msg,
}: {
  promos: PromoRow[];
  onAdd: (p: PromoRow) => Promise<string | null>;
  onToggle: (code: string) => Promise<void>;
  msg: string;
}) {
  const [code, setCode] = useState('');
  const [pct, setPct] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [localMsg, setLocalMsg] = useState('');

  const add = async () => {
    const c = code.trim().toUpperCase();
    const p = parseStrictInt(pct);
    if (!c || p === null || p < 1 || p > 90) { setLocalMsg('Promo needs a code and a whole percent between 1 and 90.'); return; }
    if (promos.some((x) => x.code.toUpperCase() === c)) { setLocalMsg(`Promo code ${c} already exists — edit its status below instead of adding it again.`); return; }
    const f = from.trim(); const t = to.trim();
    if ((f && !DATE_RE.test(f)) || (t && !DATE_RE.test(t))) { setLocalMsg('Validity dates must look like YYYY-MM-DD (or stay blank).'); return; }
    if (f && t && f > t) { setLocalMsg('Validity start date must be before the end date.'); return; }
    const err = await onAdd({ code: c, pct: p, active: true, ...(f ? { validFrom: f } : {}), ...(t ? { validTo: t } : {}) });
    if (err) { setLocalMsg(err); return; }
    setLocalMsg(''); setCode(''); setPct(''); setFrom(''); setTo('');
  };

  return (
    <Panel>
      <PanelHead title="Promo codes" aside="One saving at a time — never stacked" />
      {msg ? <Text style={styles.msg}>{msg}</Text> : null}
      {localMsg ? <Text style={styles.msg}>{localMsg}</Text> : null}
      {promos.length === 0 ? (
        <EmptyNote title="No promo codes" body="Add a code below. Customers enter it at booking; the largest single saving always wins." />
      ) : (
        promos.map((p) => (
          <View key={p.code} style={styles.promoRow}>
            <Text style={[styles.line, { flex: 1 }]}>
              {p.code} — {p.pct}% off · {p.active ? 'active' : 'inactive'}{p.validFrom || p.validTo ? ` · ${p.validFrom ?? '…'} → ${p.validTo ?? '…'}` : ''}
            </Text>
            <Pressable onPress={() => onToggle(p.code)} accessibilityRole="button" style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}>
              <Text style={styles.smallBtnText}>{p.active ? 'Deactivate' : 'Activate'}</Text>
            </Pressable>
          </View>
        ))
      )}
      <Text style={[styles.blockTitle, { marginTop: theme.space.lg }]}>Add a promo</Text>
      <TextInput value={code} onChangeText={setCode} placeholder="New code (e.g. WELCOME10)" placeholderTextColor={theme.muted} autoCapitalize="characters" style={styles.input} />
      <TextInput value={pct} onChangeText={setPct} placeholder="Percent off (1–90)" placeholderTextColor={theme.muted} keyboardType="number-pad" style={styles.input} />
      <TextInput value={from} onChangeText={setFrom} placeholder="Valid from (YYYY-MM-DD, optional)" placeholderTextColor={theme.muted} style={styles.input} />
      <TextInput value={to} onChangeText={setTo} placeholder="Valid until (YYYY-MM-DD, optional)" placeholderTextColor={theme.muted} style={styles.input} />
      <View style={{ marginTop: theme.space.md }}>
        <AdminButton label="Add Promo" onPress={add} />
      </View>
    </Panel>
  );
}

const TOGGLE_ROWS: { key: keyof AppToggles; label: string; hint: string }[] = [
  { key: 'calculator', label: 'Price Calculator', hint: 'Customer tool: estimate a basket before booking' },
  { key: 'stainGuide', label: 'Stain Guide', hint: 'Customer guide for common stains' },
  { key: 'timeline', label: 'Order Timeline', hint: 'Customer view of the 7 order stages' },
  { key: 'offerActive', label: 'FLAT 50% Offer Active', hint: 'First 3 orders saving — largest single saving wins' },
  { key: 'finalBillApproval', label: 'Customer must approve final bill', hint: 'Founder decision pending — currently off' },
];

function Toggles({ toggles, onChange }: { toggles: AppToggles; onChange: (t: AppToggles) => Promise<void> }) {
  return (
    <Panel>
      <PanelHead title="Feature toggles" aside="Off means fully absent for customers" />
      {TOGGLE_ROWS.map(({ key, label, hint }) => (
        <Pressable
          key={key}
          onPress={() => onChange({ ...toggles, [key]: !toggles[key] })}
          accessibilityRole="switch"
          accessibilityLabel={label}
          accessibilityState={{ checked: toggles[key] }}
          style={({ pressed }) => [styles.toggleRow, pressed && styles.pressed]}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.toggleLabel}>{label}</Text>
            <Text style={styles.muted}>{hint}</Text>
          </View>
          <View pointerEvents="none">
            <Switch value={toggles[key]} trackColor={{ true: theme.green }} />
          </View>
        </Pressable>
      ))}
      <Text style={styles.note}>When a toggle is off, that feature disappears completely for customers — no dead links, no empty gaps. Catalogue prices, offers and FAQs are edited in the website admin today; the app catalogue re-extracts from the same source. Full in-app editing arrives with the connected backend.</Text>
    </Panel>
  );
}

function Audit({ audit, onExportCsv }: { audit: AuditEntry[]; onExportCsv: () => void }) {
  return (
    <View>
      <Panel>
        <PanelHead title="Customers & export" />
        <Text style={styles.line}>Exports are audit-logged and shared as a file — customer phones are never dumped on screen.</Text>
        <View style={{ marginTop: theme.space.md }}>
          <AdminButton label="Export Customers (CSV)" onPress={onExportCsv} />
        </View>
      </Panel>
      <Panel>
        <PanelHead title="Audit log" aside="Newest first" />
        {audit.length === 0 ? (
          <EmptyNote title="No activity yet" body="Admin actions — order updates, promo changes, exports — will be recorded here." />
        ) : (
          audit.slice(0, 30).map((a, i) => (
            <View key={i} style={styles.auditRow}>
              <Text style={styles.auditMain}>{a.action} · {a.detail}</Text>
              <Text style={styles.muted}>{formatStamp(a.at)} · {a.actor}</Text>
            </View>
          ))
        )}
      </Panel>
    </View>
  );
}

export function ManageScreen({
  sub, onSub, orders, promos, toggles, audit, msg, search,
  onAddPromo, onTogglePromo, onToggles, onExportCsv,
}: {
  sub: ManageSub;
  onSub: (s: ManageSub) => void;
  orders: Order[];
  promos: PromoRow[];
  toggles: AppToggles;
  audit: AuditEntry[];
  msg: string;
  search: string;
  onAddPromo: (p: PromoRow) => Promise<string | null>;
  onTogglePromo: (code: string) => Promise<void>;
  onToggles: (t: AppToggles) => Promise<void>;
  onExportCsv: () => void;
}) {
  return (
    <View>
      <View style={styles.filterRow}>
        {SUBS.map((s) => (
          <Pressable key={s.key} onPress={() => onSub(s.key)} accessibilityRole="button" accessibilityState={{ selected: sub === s.key }} style={({ pressed }) => [styles.filterChip, sub === s.key && styles.filterChipActive, pressed && styles.pressed]}>
            <Text style={[styles.filterText, sub === s.key && styles.filterTextActive]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>
      {sub === 'prices' ? <PriceList search={search} /> : null}
      {sub === 'slots' ? <Slots orders={orders} /> : null}
      {sub === 'promos' ? <Promos promos={promos} onAdd={onAddPromo} onToggle={onTogglePromo} msg={msg} /> : null}
      {sub === 'toggles' ? <Toggles toggles={toggles} onChange={onToggles} /> : null}
      {sub === 'audit' ? <Audit audit={audit} onExportCsv={onExportCsv} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm, marginBottom: theme.space.md },
  filterChip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: theme.line, backgroundColor: '#FFFFFF', justifyContent: 'center' },
  filterChipActive: { backgroundColor: theme.green, borderColor: theme.green },
  filterText: { fontFamily: fonts.semiBold, fontSize: 13, color: theme.ink },
  filterTextActive: { color: '#FFFFFF' },
  note: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: theme.space.sm, marginBottom: theme.space.md, lineHeight: 18 },
  muted: { fontFamily: fonts.regular, fontSize: 12.5, color: theme.muted, marginTop: 2, lineHeight: 17 },
  line: { fontFamily: fonts.regular, fontSize: 13.5, color: theme.ink, lineHeight: 19 },
  msg: { fontFamily: fonts.medium, fontSize: 13, color: theme.green, marginBottom: theme.space.sm, lineHeight: 18 },
  svcHead: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.md, alignItems: 'center', flexWrap: 'wrap' },
  svcName: { fontFamily: fonts.bold, fontSize: 16, color: theme.ink },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.md, paddingVertical: 7, minHeight: 36, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.line },
  price: { fontFamily: fonts.bold, fontSize: 13.5, color: theme.ink },
  unit: { fontFamily: fonts.regular, fontSize: 11.5, color: theme.muted },
  rowLine: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.md, paddingVertical: 10, minHeight: 44, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.line },
  rowLabel: { fontFamily: fonts.regular, fontSize: 14, color: theme.ink, flex: 1 },
  rowValue: { fontFamily: fonts.semiBold, fontSize: 13.5, color: theme.ink },
  blockTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: theme.ink, marginBottom: theme.space.sm },
  promoRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, minHeight: 52, paddingVertical: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.line },
  smallBtn: { borderWidth: 1, borderColor: theme.line, backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  smallBtnText: { fontFamily: fonts.bold, fontSize: 13, color: theme.green },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.line, borderRadius: theme.radiusSm, paddingHorizontal: 14, minHeight: 52, fontFamily: fonts.regular, fontSize: 16, color: theme.ink, marginTop: theme.space.sm },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.md, minHeight: 60, borderBottomWidth: 1, borderBottomColor: theme.line },
  toggleLabel: { fontFamily: fonts.semiBold, fontSize: 14.5, color: theme.ink },
  auditRow: { paddingVertical: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.line, minHeight: 44 },
  auditMain: { fontFamily: fonts.medium, fontSize: 13.5, color: theme.ink, lineHeight: 18 },
  pressed: { transform: [{ scale: 0.97 }] },
});

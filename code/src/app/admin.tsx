import React, { useCallback, useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { router, useNavigation } from 'expo-router';
import { EmptyState, PrimaryButton } from '../components/ui';
import { DEFAULT_TOGGLES, normalizeToggles, type AppToggles } from '../components/settings';
import { store, type AuditEntry, type Profile, type StoredOrder } from '../lib/store';
import { acceptOrder, advanceOrder, getSyncStatus, rejectOrder, transitionOrder } from '../lib/sync';
import { STATUS_WORDING, type Order, type OrderStatus } from '../lib/orders';
import { formatINR } from '../lib/pricing';
import { useAuth } from '../context/AuthContext';
import { pilotAdminEnabled } from '../lib/config';
import { theme } from '../theme';
import { AdminShell, type AdminTab, type ManageSub } from '../components/admin/AdminShell';
import { DashboardScreen } from '../components/admin/DashboardScreen';
import { OrdersScreen, type OrderActions } from '../components/admin/OrdersScreen';
import { InvoicesScreen } from '../components/admin/InvoicesScreen';
import { ContactsScreen } from '../components/admin/ContactsScreen';
import { ReportsScreen } from '../components/admin/ReportsScreen';
import { ManageScreen } from '../components/admin/ManageScreen';
import { SocialScreen } from '../components/admin/SocialScreen';
import type { PromoRow } from '../components/admin/shared';

// CSV building, formula-injection sanitising and export audit-logging live
// in store.buildCustomersCsv (store lane) — this screen only shares the
// result, so every export leaves exactly one audit trail (H-11).

const TAB_TITLES: Record<AdminTab, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: "Today's orders, pickups and pipeline" },
  orders: { title: 'Orders', subtitle: 'Accept, count and track every order' },
  invoices: { title: 'Invoices', subtitle: 'Bills · Cash / UPI on delivery' },
  contacts: { title: 'Contacts', subtitle: 'Customers from real bookings' },
  reports: { title: 'Reports', subtitle: 'Numbers from real orders only' },
  manage: { title: 'Manage', subtitle: 'Price list, slots, promos and settings' },
  social: { title: 'Social & Automation', subtitle: 'Connect-ready channels — nothing live yet' },
};

// ADMIN / OPERATIONS — login-only, never public. Pilot shortcut is gated
// OFF by default (HIGH-2): dev build + EXPO_PUBLIC_PILOT_ADMIN=1 only.
// Production: server-side admin auth + 2FA (schema ready, 2FA-ready).
// Warm Boutique redesign (founder-picked Option 3): deep-green collapsible
// sidebar, sober stage chips, care-label price cards. All order logic goes
// through the store's guarded transitions (H-14) — prices never change here.
export default function AdminScreen() {
  const { session, login } = useAuth();
  const navigation = useNavigation();
  const [orders, setOrders] = useState<Order[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [toggles, setToggles] = useState<AppToggles>(DEFAULT_TOGGLES);
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [manageSub, setManageSub] = useState<ManageSub>('prices');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<OrderStatus | null>(null);
  const [selected, setSelected] = useState<Order | null>(null);

  // The shell carries its own top bar, so the stack header steps aside.
  useEffect(() => { navigation.setOptions({ headerShown: false }); }, [navigation]);

  const load = useCallback(async () => {
    const [allOrders, allProfiles, allPromos, allAudit, settings] = await Promise.all([
      store.getAllOrders('admin'),
      store.getProfiles(),
      store.getPromos(),
      store.getAudit(),
      store.getSettings(DEFAULT_TOGGLES),
    ]);
    const sorted = allOrders.filter((o) => !o.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    setOrders(sorted);
    setProfiles(allProfiles);
    setPromos(allPromos as PromoRow[]);
    setAudit(allAudit);
    setToggles(normalizeToggles(settings));
    setSelected((prev) => (prev ? sorted.find((o) => o.id === prev.id) ?? prev : prev));
  }, []);

  // Fetch operations data once an admin session exists. State is set only
  // inside the async fetch; cancelled flag drops stale results.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (session?.role !== 'admin') return;
      const [allOrders, allProfiles, allPromos, allAudit, settings] = await Promise.all([
        store.getAllOrders('admin'),
        store.getProfiles(),
        store.getPromos(),
        store.getAudit(),
        store.getSettings(DEFAULT_TOGGLES),
      ]);
      if (cancelled) return;
      setOrders(allOrders.filter((o) => !o.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setProfiles(allProfiles);
      setPromos(allPromos as PromoRow[]);
      setAudit(allAudit);
      setToggles(normalizeToggles(settings));
    })();
    return () => { cancelled = true; };
  }, [session]);

  if (!session || session.role !== 'admin') {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Operations area"
          body={`This area is for ClothLab operations only and is never public. Production requires server admin login with 2FA.${pilotAdminEnabled ? ' Pilot access (dev only) creates a local admin session.' : ''}`}
          actionLabel="Back to Home"
          onAction={() => router.replace('/')}
        />
        {pilotAdminEnabled ? (
          <View style={{ marginTop: 16, alignSelf: 'stretch' }}>
            <PrimaryButton label="Continue as Admin (Pilot)" onPress={async () => { await login('admin', 'admin'); await store.logAudit('admin', 'admin_login_pilot', 'Local pilot admin session'); }} />
          </View>
        ) : null}
      </View>
    );
  }

  // Single guarded path for every status change (H-14, MED-3 wiring):
  // actions go through src/lib/sync.ts (acceptOrder / rejectOrder /
  // advanceOrder / transitionOrder), which validate via
  // store.transitionOrderStatus — transition map, final-bill window,
  // money locks and version check. In local mode behaviour is identical;
  // at connect time the same calls drive the backend adapter. Guard
  // messages are surfaced instead of failing silently.
  const runAction = async (fn: () => Promise<Order>, doneMsg: string) => {
    try {
      const updated = await fn();
      setSelected(updated);
      await load();
      setMsg(doneMsg);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Update was blocked. Reload and try again.');
      await load();
    }
  };

  const actions: OrderActions = {
    accept: (o) => runAction(
      () => acceptOrder(o.id, 'admin', { note: 'Admin accepted — pickup scheduled', expectedVersion: (o as StoredOrder).version }),
      'Admin accepted — pickup scheduled',
    ),
    // MED-2: reason is required (UI blocks empty; sync.rejectOrder also
    // throws without one) and lands in history + audit as "Rejected: …".
    reject: (o, reason) => runAction(
      () => rejectOrder(o.id, 'admin', reason, { expectedVersion: (o as StoredOrder).version }),
      `Rejected: ${reason}`,
    ),
    // The UI only ever offers the next stage, which is exactly what
    // advanceOrder moves to (one stage forward in the 7-stage flow).
    advance: (o, to) => runAction(
      () => advanceOrder(o.id, 'admin', { note: `Status -> ${to}`, expectedVersion: (o as StoredOrder).version }),
      `Status -> ${to}`,
    ),
    saveFinalBill: (o, amount, reason) => runAction(
      () => transitionOrder(o.id, o.status === 'confirmed' ? 'picked-up' : o.status, 'admin', {
        note: `Final bill set to ${formatINR(amount)} — ${reason}`,
        expectedVersion: (o as StoredOrder).version,
        finalTotal: amount,
      }),
      `Final bill set to ${formatINR(amount)} — ${reason}`,
    ),
    assignPartner: async (o) => {
      try {
        await store.updateOrder({ ...o, partnerId: 'partner-1', history: [...o.history, { status: o.status, at: new Date().toISOString(), note: 'Assigned to partner-1' }] });
        await store.logAudit('admin', 'order_update', `${o.code}: Assigned to partner-1`);
        await load();
        setMsg('Assigned to partner-1');
      } catch (e) {
        setMsg(e instanceof Error ? e.message : 'Update was blocked. Reload and try again.');
        await load();
      }
    },
  };

  const addPromo = async (p: PromoRow): Promise<string | null> => {
    const next: PromoRow[] = [...promos, p];
    // savePromos audit-logs promo add/change/remove automatically (H-12).
    await store.savePromos(next);
    setPromos(next);
    setMsg('Promo added.');
    setAudit(await store.getAudit());
    return null;
  };

  const togglePromoActive = async (code: string) => {
    const next = promos.map((p) => (p.code === code ? { ...p, active: !p.active } : p));
    await store.savePromos(next);
    const changed = next.find((p) => p.code === code);
    setPromos(next);
    setMsg(`Promo ${code} is now ${changed?.active ? 'active' : 'inactive'}.`);
    setAudit(await store.getAudit());
  };

  const changeToggles = async (next: AppToggles) => {
    setToggles(next);
    await store.saveSettings(next);
    const changedKey = (Object.keys(next) as (keyof AppToggles)[]).find((k) => next[k] !== toggles[k]);
    if (changedKey) await store.logAudit('admin', 'settings', `${changedKey}=${next[changedKey]}`);
    setAudit(await store.getAudit());
  };

  const exportCsv = async () => {
    // buildCustomersCsv sanitises formula injection and audit-logs the
    // export (H-11/H-12). Hand off via the share sheet instead of dumping
    // customer phones as raw text on screen.
    const csvText = await store.buildCustomersCsv('admin');
    setAudit(await store.getAudit());
    await Share.share({ message: csvText, title: 'ClothLab customers (CSV)' });
    setMsg('Customer CSV export ready — check your share options.');
  };

  const navigate = (t: AdminTab, sub?: ManageSub) => {
    setTab(t);
    if (sub) setManageSub(sub);
    if (t !== 'orders') setSelected(null);
    setMsg('');
  };

  const openOrder = (o: Order) => { setSelected(o); setTab('orders'); };
  const openOrdersAtStage = (s?: OrderStatus) => { setStageFilter(s ?? null); setSelected(null); setTab('orders'); };
  const findOrdersForPhone = (phone: string) => { setSearch(phone); setStageFilter(null); setSelected(null); setTab('orders'); };

  const head = TAB_TITLES[tab];

  return (
    <AdminShell
      tab={tab}
      manageSub={manageSub}
      onNavigate={navigate}
      title={head.title}
      subtitle={tab === 'orders' && selected ? `${selected.code} · ${STATUS_WORDING[selected.status]}` : head.subtitle}
      search={search}
      onSearch={setSearch}
      syncLabel={getSyncStatus().label}
    >
      {tab === 'dashboard' ? (
        <DashboardScreen orders={orders} onOpenOrders={openOrdersAtStage} onOpenOrder={openOrder} />
      ) : null}
      {tab === 'orders' ? (
        <OrdersScreen
          orders={orders}
          search={search}
          stageFilter={stageFilter}
          onStageFilter={setStageFilter}
          selected={selected}
          onSelect={setSelected}
          actions={actions}
          msg={msg}
        />
      ) : null}
      {tab === 'invoices' ? <InvoicesScreen orders={orders} onOpenOrder={openOrder} /> : null}
      {tab === 'contacts' ? (
        <ContactsScreen orders={orders} profiles={profiles} search={search} onExportCsv={exportCsv} onFindOrders={findOrdersForPhone} />
      ) : null}
      {tab === 'reports' ? <ReportsScreen orders={orders} /> : null}
      {tab === 'manage' ? (
        <ManageScreen
          sub={manageSub}
          onSub={setManageSub}
          orders={orders}
          promos={promos}
          toggles={toggles}
          audit={audit}
          msg={msg}
          search={search}
          onAddPromo={addPromo}
          onTogglePromo={togglePromoActive}
          onToggles={changeToggles}
          onExportCsv={exportCsv}
        />
      ) : null}
      {tab === 'social' ? <SocialScreen /> : null}
    </AdminShell>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, padding: 16, justifyContent: 'center', backgroundColor: theme.cream },
});

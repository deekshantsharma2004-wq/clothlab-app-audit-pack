import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme, fonts } from '../../theme';
import { STATUS_FLOW, type OrderStatus } from '../../lib/orders';

// Warm Boutique (Option 3) admin tokens — from the founder-picked mockup
// (admin-design-round-2026-12-06/option-3-warm-boutique). Brand lock stays:
// green #14432F + cream + Plus Jakarta Sans. Card tone is the mockup's
// #FFFDF8 (warmer than pure white); panels are 20px radius, editorial type.
export const adminTheme = {
  card: '#FFFDF8',
  sideLine: '#2A5A44',
  sideHover: '#1B5138',
  sideActiveBg: '#FAF6EE',
  warnBg: '#FBF3DF',
  warnInk: '#7A5A12',
  careDash: '#C9BFA6',
  danger: '#9C2B1B',
  dangerBg: '#FBEAE5',
  panelRadius: 20,
  sidebarWidth: 248,
  railWidth: 76,
};

// Promo rows may carry optional validity dates. The store persists promos as
// JSON, so extra fields round-trip; the typed store shape is extended here
// until the store lane widens it (documented for the coordinator).
export type PromoRow = { code: string; pct: number; active: boolean; validFrom?: string; validTo?: string };

// Mask a phone for list display: keep only the last 4 digits (H-11 / L-06).
// The single-order detail still shows the full number because operations
// must call the customer to confirm pickup.
export function maskPhone(phone: string): string {
  const digits = String(phone).replace(/\D/g, '');
  return digits.length > 4 ? `+91 ••••••${digits.slice(-4)}` : '+91 ••••';
}

// Strict integer parse: rejects "12abc", "1.5", "", negatives (H-08).
export function parseStrictInt(raw: string): number | null {
  const t = raw.trim();
  if (!/^\d+$/.test(t)) return null;
  const v = Number(t);
  return Number.isSafeInteger(v) ? v : null;
}

// Friendly local stamp, e.g. "6 Dec, 2:30 PM" (L-19).
export function formatStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Short stage names for chips/timeline (full customer wording stays in
// STATUS_WORDING for the order detail).
export const STAGE_SHORT: Record<OrderStatus, string> = {
  new: 'Order placed',
  confirmed: 'Pickup scheduled',
  'picked-up': 'Picked up & counted',
  processing: 'Cleaning',
  ready: 'Ready',
  'out-for-delivery': 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function stageIndex(status: OrderStatus): number {
  return STATUS_FLOW.indexOf(status);
}

export function Panel({ children, hero }: { children: React.ReactNode; hero?: boolean }) {
  return <View style={[styles.panel, hero && styles.heroPanel]}>{children}</View>;
}

export function PanelHead({ title, aside }: { title: string; aside?: string }) {
  return (
    <View style={styles.panelHead}>
      <Text style={styles.panelTitle}>{title}</Text>
      {aside ? <Text style={styles.panelAside}>{aside}</Text> : null}
    </View>
  );
}

// Sober empty state: dashed border, one clear line, no decoration.
export function EmptyNote({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
    </View>
  );
}

export function Pill({ label, tone }: { label: string; tone?: 'warn' | 'green' }) {
  return (
    <View style={[styles.pill, tone === 'warn' && styles.pillWarn, tone === 'green' && styles.pillGreen]}>
      <Text style={[styles.pillText, tone === 'warn' && styles.pillWarnText, tone === 'green' && styles.pillGreenText]}>{label}</Text>
    </View>
  );
}

// Elegant stage chips (founder fix: no giant zeros). Stage name + small
// count; zero counts stay small and muted. Tap a chip to filter orders.
export function StageChips({
  counts,
  active,
  onPick,
}: {
  counts: Partial<Record<OrderStatus, number>>;
  active?: OrderStatus | null;
  onPick?: (s: OrderStatus) => void;
}) {
  return (
    <View style={styles.chipsWrap}>
      {STATUS_FLOW.map((s) => {
        const n = counts[s] ?? 0;
        const isActive = active === s;
        return (
          <Pressable
            key={s}
            onPress={onPick ? () => onPick(s) : undefined}
            accessibilityRole={onPick ? 'button' : undefined}
            accessibilityLabel={`${STAGE_SHORT[s]}: ${n} orders`}
            style={({ pressed }) => [styles.chip, isActive && styles.chipActive, pressed && styles.pressed]}
          >
            <Text style={[styles.chipText, isActive && styles.chipTextActive]}>{STAGE_SHORT[s]}</Text>
            <Text style={[styles.chipCount, isActive && styles.chipCountActive]}>{n}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Stitched care-label card (Option 3 signature): dashed border + label tab.
export function CareLabelCard({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.careCard}>
      <View style={styles.careTab}>
        <Text style={styles.careTabText}>CLOTHLAB · CARE LABEL</Text>
      </View>
      {children}
    </View>
  );
}

export function AdminButton({
  label,
  onPress,
  kind = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet' | 'danger';
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        kind === 'quiet' && styles.btnQuiet,
        kind === 'danger' && styles.btnDanger,
        disabled && styles.btnDisabled,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.btnText, kind === 'quiet' && styles.btnQuietText, kind === 'danger' && styles.btnDangerText]}>{label}</Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  panel: {
    backgroundColor: adminTheme.card,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: adminTheme.panelRadius,
    padding: theme.space.xxl,
    marginBottom: theme.space.lg,
  },
  heroPanel: { borderLeftWidth: 6, borderLeftColor: theme.accent },
  panelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: theme.space.md, flexWrap: 'wrap', marginBottom: theme.space.md },
  panelTitle: { fontFamily: fonts.bold, fontSize: 17, color: theme.ink, letterSpacing: -0.2 },
  panelAside: { fontFamily: fonts.regular, fontSize: 12.5, color: theme.muted },
  empty: { borderWidth: 1.5, borderColor: theme.line, borderStyle: 'dashed', borderRadius: theme.radius, padding: theme.space.xl, alignItems: 'center' },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 15.5, color: theme.ink, textAlign: 'center' },
  emptyBody: { fontFamily: fonts.regular, fontSize: 13.5, color: theme.muted, textAlign: 'center', marginTop: theme.space.xs, lineHeight: 19 },
  pill: { borderWidth: 1, borderColor: theme.line, backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, minHeight: 30, justifyContent: 'center' },
  pillWarn: { backgroundColor: adminTheme.warnBg, borderColor: adminTheme.warnBg },
  pillGreen: { backgroundColor: theme.green, borderColor: theme.green },
  pillText: { fontFamily: fonts.bold, fontSize: 12.5, color: theme.green },
  pillWarnText: { color: adminTheme.warnInk },
  pillGreenText: { color: '#FFFFFF' },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: theme.line, backgroundColor: '#FFFFFF',
    borderRadius: 999, paddingHorizontal: 14, minHeight: 44,
  },
  chipActive: { backgroundColor: theme.green, borderColor: theme.green },
  chipText: { fontFamily: fonts.semiBold, fontSize: 13, color: theme.ink },
  chipTextActive: { color: '#FFFFFF' },
  chipCount: { fontFamily: fonts.bold, fontSize: 12, color: theme.muted },
  chipCountActive: { color: '#FFFFFF' },
  pressed: { transform: [{ scale: 0.97 }] },
  careCard: {
    borderWidth: 1.5, borderColor: adminTheme.careDash, borderStyle: 'dashed',
    borderRadius: adminTheme.panelRadius, padding: theme.space.xxl,
    paddingTop: theme.space.xxxl, backgroundColor: adminTheme.card, marginBottom: theme.space.lg,
  },
  careTab: { position: 'absolute', top: -9, left: 18, backgroundColor: theme.cream, paddingHorizontal: 8 },
  careTabText: { fontFamily: fonts.extraBold, fontSize: 10, letterSpacing: 1.8, color: theme.muted },
  btn: { backgroundColor: theme.green, borderRadius: theme.radiusSm, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.space.lg, paddingVertical: theme.space.sm },
  btnQuiet: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.line },
  btnDanger: { backgroundColor: adminTheme.dangerBg, borderWidth: 1, borderColor: adminTheme.dangerBg },
  btnDisabled: { opacity: 0.45 },
  btnText: { fontFamily: fonts.bold, fontSize: 14.5, color: '#FFFFFF', textAlign: 'center' },
  btnQuietText: { color: theme.green },
  btnDangerText: { color: adminTheme.danger },
});

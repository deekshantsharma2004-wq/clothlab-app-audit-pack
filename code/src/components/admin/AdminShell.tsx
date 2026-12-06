import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme, fonts } from '../../theme';
import { adminTheme, Pill } from './shared';

export type AdminTab = 'dashboard' | 'orders' | 'invoices' | 'contacts' | 'reports' | 'manage' | 'social';
export type ManageSub = 'prices' | 'slots' | 'promos' | 'toggles' | 'audit';

const SIDEBAR_KEY = 'cl_admin_sidebar_collapsed';
const WIDE_BREAK = 900;

type NavItem = { tab: AdminTab; sub?: ManageSub; label: string; glyph: string };

const MAIN_NAV: NavItem[] = [
  { tab: 'dashboard', label: 'Dashboard', glyph: '▦' },
  { tab: 'orders', label: 'Orders', glyph: '▤' },
  { tab: 'invoices', label: 'Invoices', glyph: '▥' },
  { tab: 'contacts', label: 'Contacts', glyph: '◉' },
  { tab: 'reports', label: 'Reports', glyph: '▧' },
];

const MANAGE_NAV: NavItem[] = [
  { tab: 'manage', sub: 'prices', label: 'Price List', glyph: '▨' },
  { tab: 'manage', sub: 'slots', label: 'Pickup Slots', glyph: '◷' },
  { tab: 'manage', sub: 'promos', label: 'Promo Codes', glyph: '%' },
  { tab: 'manage', sub: 'toggles', label: 'Feature Toggles', glyph: '◐' },
  { tab: 'manage', sub: 'audit', label: 'Audit Log', glyph: '≡' },
  { tab: 'social', label: 'Social & Automation', glyph: '✉' },
];

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduced(v); }).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v: boolean) => setReduced(v));
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduced;
}

// Warm Boutique shell: deep-green sidebar that slides in/out.
// Wide screens (>=900px): fixed rail, collapsible to an icon rail, state
// remembered in AsyncStorage. Phone: overlay drawer with scrim.
// Motion per design_motion_spec: transform/opacity only, 200ms ease-out,
// off entirely under reduced motion.
export function AdminShell({
  tab, manageSub, onNavigate, title, subtitle, search, onSearch, syncLabel, children,
}: {
  tab: AdminTab;
  manageSub: ManageSub;
  onNavigate: (tab: AdminTab, sub?: ManageSub) => void;
  title: string;
  subtitle: string;
  search: string;
  onSearch: (q: string) => void;
  /** Honest sync badge from getSyncStatus() (MED-3) — never fake-live. */
  syncLabel?: string;
  children: React.ReactNode;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= WIDE_BREAK;
  const reduced = useReducedMotion();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Lazy state (not refs) for animated values — created once, stable identity.
  const [drawerX] = useState(() => new Animated.Value(-adminTheme.sidebarWidth));
  const [scrim] = useState(() => new Animated.Value(0));
  // Drawer only exists on narrow screens; derive the effective state.
  const effectiveDrawerOpen = drawerOpen && !wide;

  useEffect(() => {
    AsyncStorage.getItem(SIDEBAR_KEY).then((v) => { if (v === '1') setCollapsed(true); }).catch(() => undefined);
  }, []);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    AsyncStorage.setItem(SIDEBAR_KEY, next ? '1' : '0').catch(() => undefined);
  };

  useEffect(() => {
    const dur = reduced ? 0 : 200;
    Animated.parallel([
      Animated.timing(drawerX, { toValue: effectiveDrawerOpen ? 0 : -adminTheme.sidebarWidth, duration: dur, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(scrim, { toValue: effectiveDrawerOpen ? 1 : 0, duration: dur, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [effectiveDrawerOpen, drawerX, scrim, reduced]);

  const go = (t: AdminTab, sub?: ManageSub) => { onNavigate(t, sub); setDrawerOpen(false); };

  const navLink = (item: NavItem, iconOnly: boolean) => {
    const active = item.tab === tab && (item.sub === undefined || item.sub === manageSub);
    return (
      <Pressable
        key={`${item.tab}-${item.sub ?? ''}-${item.label}`}
        onPress={() => go(item.tab, item.sub)}
        accessibilityRole="button"
        accessibilityLabel={item.label}
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [styles.navLink, iconOnly && styles.navLinkRail, active && styles.navLinkActive, pressed && styles.pressed]}
      >
        <Text style={[styles.navGlyph, active && styles.navGlyphActive]}>{item.glyph}</Text>
        {!iconOnly ? <Text style={[styles.navText, active && styles.navTextActive]}>{item.label}</Text> : null}
      </Pressable>
    );
  };

  const sidebarBody = (iconOnly: boolean) => (
    <View style={[styles.sidebarInner, { paddingTop: insets.top + theme.space.lg, paddingBottom: insets.bottom + theme.space.lg }]}>
      <View style={styles.brand}>
        <View style={styles.brandMark}><Text style={styles.brandMarkText}>CL</Text></View>
        {!iconOnly ? (
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.brandName}>ClothLab</Text>
            <Text style={styles.brandSub}>Operations · Jaipur</Text>
          </View>
        ) : null}
      </View>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        {MAIN_NAV.map((i) => navLink(i, iconOnly))}
        {!iconOnly ? <Text style={styles.navHead}>Manage</Text> : <View style={styles.navDivider} />}
        {MANAGE_NAV.map((i) => navLink(i, iconOnly))}
      </ScrollView>
      <View style={styles.sideFoot}>
        <View style={styles.dotRow}>
          <View style={styles.dot} />
          {!iconOnly ? <Text style={styles.sideFootText}>{syncLabel ?? 'Backend not connected yet'}</Text> : null}
        </View>
        {!iconOnly ? <Text style={styles.sideFootMuted}>Support WhatsApp — setup pending</Text> : null}
        {wide ? (
          <Pressable onPress={toggleCollapsed} accessibilityRole="button" accessibilityLabel={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} style={({ pressed }) => [styles.collapseBtn, pressed && styles.pressed]}>
            <Text style={styles.collapseText}>{collapsed ? '›' : '‹'}</Text>
            {!iconOnly ? <Text style={styles.collapseLabel}>Collapse</Text> : null}
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      {wide ? (
        <View style={[styles.sidebar, { width: collapsed ? adminTheme.railWidth : adminTheme.sidebarWidth }]}>
          {sidebarBody(collapsed)}
        </View>
      ) : null}

      <View style={styles.main}>
        <View style={[styles.topbar, { paddingTop: insets.top + theme.space.md }]}>
          <View style={styles.topbarRow}>
            {!wide ? (
              <Pressable onPress={() => setDrawerOpen(true)} accessibilityRole="button" accessibilityLabel="Open menu" style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}>
                <Text style={styles.iconBtnText}>☰</Text>
              </Pressable>
            ) : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.h1, !wide && styles.h1Narrow]} numberOfLines={1}>{title}</Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
            {wide ? <Pill label="Setup pending" tone="warn" /> : null}
            <View style={styles.avatar}><Text style={styles.avatarText}>CL</Text></View>
          </View>
          {!wide ? (
            <View style={styles.pillRow}><Pill label="Setup pending" tone="warn" /></View>
          ) : null}
          <View style={styles.search}>
            <Text style={styles.searchGlyph}>⌕</Text>
            <TextInput
              value={search}
              onChangeText={onSearch}
              placeholder="Search orders or customers…"
              placeholderTextColor={theme.muted}
              accessibilityLabel="Search orders or customers"
              style={styles.searchInput}
              returnKeyType="search"
            />
            {wide ? <Text style={styles.kbd}>⌘K</Text> : null}
          </View>
        </View>
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + theme.space.xxxl }]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>

      {!wide ? (
        <>
          <Animated.View pointerEvents={effectiveDrawerOpen ? 'auto' : 'none'} style={[styles.scrim, { opacity: scrim }]}>
            <Pressable style={{ flex: 1 }} onPress={() => setDrawerOpen(false)} accessibilityLabel="Close menu" />
          </Animated.View>
          <Animated.View style={[styles.drawer, { transform: [{ translateX: drawerX }] }]}>
            {sidebarBody(false)}
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: theme.cream },
  sidebar: { backgroundColor: theme.green, flexShrink: 0 },
  sidebarInner: { flex: 1, paddingHorizontal: theme.space.lg },
  brand: { flexDirection: 'row', gap: theme.space.md, alignItems: 'center', paddingBottom: theme.space.lg, borderBottomWidth: 1, borderBottomColor: adminTheme.sideLine, marginBottom: theme.space.sm },
  brandMark: { width: 44, height: 44, borderRadius: 12, backgroundColor: adminTheme.sideActiveBg, alignItems: 'center', justifyContent: 'center' },
  brandMarkText: { fontFamily: fonts.extraBold, fontSize: 15, color: theme.green },
  brandName: { fontFamily: fonts.extraBold, fontSize: 18, color: adminTheme.sideActiveBg, letterSpacing: -0.3 },
  brandSub: { fontFamily: fonts.regular, fontSize: 12, color: adminTheme.sideActiveBg, opacity: 0.75 },
  navHead: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', color: adminTheme.sideActiveBg, opacity: 0.6, marginTop: theme.space.lg, marginBottom: theme.space.xs, marginLeft: theme.space.sm },
  navDivider: { height: 1, backgroundColor: adminTheme.sideLine, marginVertical: theme.space.md },
  navLink: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, minHeight: 48, paddingHorizontal: theme.space.md, borderRadius: theme.radiusSm, marginBottom: 2 },
  navLinkRail: { justifyContent: 'center', paddingHorizontal: 0 },
  navLinkActive: { backgroundColor: adminTheme.sideActiveBg },
  navGlyph: { fontFamily: fonts.bold, fontSize: 16, color: adminTheme.sideActiveBg, width: 20, textAlign: 'center' },
  navGlyphActive: { color: theme.green },
  navText: { fontFamily: fonts.semiBold, fontSize: 14, color: adminTheme.sideActiveBg, flex: 1 },
  navTextActive: { color: theme.green },
  sideFoot: { borderTopWidth: 1, borderTopColor: adminTheme.sideLine, paddingTop: theme.space.md },
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.accent },
  sideFootText: { fontFamily: fonts.regular, fontSize: 12, color: adminTheme.sideActiveBg },
  sideFootMuted: { fontFamily: fonts.regular, fontSize: 12, color: adminTheme.sideActiveBg, opacity: 0.7, marginTop: 2 },
  collapseBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginTop: theme.space.sm },
  collapseText: { fontFamily: fonts.bold, fontSize: 18, color: adminTheme.sideActiveBg },
  collapseLabel: { fontFamily: fonts.semiBold, fontSize: 13, color: adminTheme.sideActiveBg },
  main: { flex: 1, minWidth: 0 },
  topbar: { paddingHorizontal: theme.space.xl, paddingBottom: theme.space.md },
  topbarRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  iconBtn: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: theme.line, backgroundColor: adminTheme.card, alignItems: 'center', justifyContent: 'center' },
  iconBtnText: { fontFamily: fonts.bold, fontSize: 18, color: theme.green },
  h1: { fontFamily: fonts.extraBold, fontSize: 28, color: theme.ink, letterSpacing: -0.6 },
  h1Narrow: { fontSize: 24 },
  pillRow: { flexDirection: 'row', marginTop: theme.space.sm },
  subtitle: { fontFamily: fonts.regular, fontSize: 13.5, color: theme.muted, marginTop: 2 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.green, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.extraBold, fontSize: 14, color: '#FFFFFF' },
  search: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, backgroundColor: adminTheme.card, borderWidth: 1, borderColor: theme.line, borderRadius: 999, paddingHorizontal: 14, minHeight: 48, marginTop: theme.space.md },
  searchGlyph: { fontFamily: fonts.regular, fontSize: 16, color: theme.muted },
  searchInput: { flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 16, color: theme.ink, minHeight: 48 },
  kbd: { fontFamily: fonts.regular, fontSize: 11, color: theme.muted, borderWidth: 1, borderColor: theme.line, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: theme.cream },
  content: { paddingHorizontal: theme.space.xl, paddingTop: theme.space.sm, maxWidth: 1280, width: '100%', alignSelf: 'center' },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(14,46,32,0.45)' },
  drawer: { position: 'absolute', top: 0, bottom: 0, left: 0, width: adminTheme.sidebarWidth, backgroundColor: theme.green, elevation: 8 },
  pressed: { transform: [{ scale: 0.97 }] },
});

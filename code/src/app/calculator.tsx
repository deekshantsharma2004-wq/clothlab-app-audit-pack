import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { services } from '../data/catalogue';
import { EmptyState, PrimaryButton } from '../components/ui';
import { loadToggles } from '../components/settings';
import { formatINR } from '../lib/pricing';
import { theme, fonts } from '../theme';

// Quick estimate: pick a service and a quantity of its starting item price.
// Full per-item estimate lives in the Basket (exact prices per item).
// Admin toggle OFF = this route renders no calculator at all (H-03).
export default function CalculatorScreen() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [slug, setSlug] = useState(services[0]?.slug ?? '');
  const [qty, setQty] = useState(5);
  const service = services.find((s) => s.slug === slug) ?? services[0];
  const estimate = service ? service.priceFrom * qty : 0;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const toggles = await loadToggles();
      if (!cancelled) setEnabled(toggles.calculator);
    })();
    return () => { cancelled = true; };
  }, []);

  if (enabled === null) {
    return <View style={styles.center}><Text style={styles.muted}>Loading…</Text></View>;
  }
  if (!enabled) {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Price calculator is unavailable right now"
          body="You can still see exact per-item prices on every service price list."
          actionLabel="Back to Home"
          onAction={() => router.replace('/')}
        />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.muted}>A quick estimate using the starting price of each service. For an exact per-item estimate, add items to your basket.</Text>

      <Text style={styles.label}>Service</Text>
      <View style={styles.chipWrap}>
        {services.map((s) => (
          <Pressable key={s.slug} onPress={() => setSlug(s.slug)} style={[styles.chip, slug === s.slug && styles.chipActive]} accessibilityRole="button">
            <Text style={[styles.chipText, slug === s.slug && styles.chipTextActive]}>{s.name}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Quantity ({service?.unit})</Text>
      <View style={styles.qtyRow}>
        <Pressable onPress={() => setQty(Math.max(1, qty - 1))} style={styles.qtyBtn} accessibilityRole="button"><Text style={styles.qtyBtnText}>−</Text></Pressable>
        <Text style={styles.qty}>{qty}</Text>
        <Pressable onPress={() => setQty(Math.min(99, qty + 1))} style={styles.qtyBtn} accessibilityRole="button"><Text style={styles.qtyBtnText}>+</Text></Pressable>
      </View>

      <View style={styles.result}>
        <Text style={styles.resultLabel}>Estimated from</Text>
        <Text style={styles.resultValue}>{formatINR(estimate)}</Text>
        <Text style={styles.note}>{service?.name} starts at {formatINR(service?.priceFrom ?? 0)} {service?.unit}. XtraSaver prices apply automatically on baskets of ₹499 or more. Your exact total is confirmed at pickup.</Text>
      </View>

      <PrimaryButton label="See Full Price List" onPress={() => router.push(`/service/${slug}`)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, padding: 16, justifyContent: 'center' },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: 6, lineHeight: 18 },
  label: { fontFamily: fonts.bold, fontSize: 14, color: theme.ink, marginTop: 18, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: theme.line, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  chipActive: { backgroundColor: theme.green, borderColor: theme.green },
  chipText: { fontFamily: fonts.medium, fontSize: 13, color: theme.ink },
  chipTextActive: { color: '#fff' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  qtyBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.green, alignItems: 'center', justifyContent: 'center' },
  qtyBtnText: { color: '#fff', fontSize: 24, fontFamily: fonts.bold },
  qty: { fontFamily: fonts.extraBold, fontSize: 22, color: theme.ink, minWidth: 40, textAlign: 'center' },
  result: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 16, marginVertical: 18 },
  resultLabel: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted },
  resultValue: { fontFamily: fonts.extraBold, fontSize: 28, color: theme.green, marginTop: 4 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted, marginTop: 8, lineHeight: 17 },
});

import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton } from '../components/ui';
import { generateSlots, estimatedDeliveryLabel, istDateISO, istDateISOPlus } from '../lib/slots';
import { theme, fonts } from '../theme';
import { useBasket } from '../context/BasketContext';

export default function SlotsScreen() {
  const { slot, setSlot, totals } = useBasket();
  const insets = useSafeAreaInsets();
  const slots = useMemo(() => generateSlots(), []);
  const byDate = useMemo(() => {
    const map = new Map<string, { dateISO: string; daySlots: typeof slots }>();
    slots.forEach((s) => {
      const entry = map.get(s.dateLabel) ?? { dateISO: s.dateISO, daySlots: [] };
      entry.daySlots.push(s);
      map.set(s.dateLabel, entry);
    });
    return Array.from(map.entries());
  }, [slots]);

  // "Today" / "Tomorrow" prefixes so customers never have to decode dates (L-18).
  const dayPrefix = (dateISO: string): string => {
    const now = new Date();
    if (dateISO === istDateISO(now)) return 'Today · ';
    if (dateISO === istDateISOPlus(now, 1)) return 'Tomorrow · ';
    return '';
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.muted}>Pickup between 10 AM and 8 PM. Slots need at least 60 minutes of notice. You can book up to 4 days ahead.</Text>

        {byDate.map(([dateLabel, { dateISO, daySlots }]) => (
          <View key={dateLabel}>
            <Text style={styles.dateLabel}>{dayPrefix(dateISO)}{dateLabel}</Text>
            <View style={styles.slotGrid}>
              {daySlots.map((s) => {
                const selected = slot?.dateISO === s.dateISO && slot?.hour === s.hour;
                return (
                  <Pressable key={`${s.dateISO}-${s.hour}`} onPress={() => setSlot(s)} style={[styles.slotChip, selected && styles.slotChipActive]} accessibilityRole="button">
                    <Text style={[styles.slotText, selected && styles.slotTextActive]}>{s.timeLabel}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Sticky booking bar (M-25): summary + CTA always reachable above the
          fold, with safe-area clearance for the home indicator (M-26). */}
      <View style={[styles.stickyBar, { paddingBottom: 12 + insets.bottom }]}>
        {slot ? (
          <View style={styles.summary}>
            <Text style={styles.summaryLabel}>Pickup: {dayPrefix(slot.dateISO)}{slot.dateLabel}, {slot.timeLabel}</Text>
            <Text style={styles.summaryLabel}>Estimated delivery: {estimatedDeliveryLabel(slot)}</Text>
            <Text style={styles.muted}>{totals.itemCount} items in basket</Text>
          </View>
        ) : (
          <Text style={styles.muted}>Choose a pickup slot to continue · {totals.itemCount} items in basket</Text>
        )}
        <PrimaryButton label="Review Booking →" disabled={!slot} onPress={() => router.push('/review')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 24 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: 6, lineHeight: 18 },
  dateLabel: { fontFamily: fonts.bold, fontSize: 15, color: theme.ink, marginTop: 18, marginBottom: 8 },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slotChip: { borderWidth: 1, borderColor: theme.line, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  slotChipActive: { backgroundColor: theme.green, borderColor: theme.green },
  slotText: { fontFamily: fonts.medium, fontSize: 13, color: theme.ink },
  slotTextActive: { color: '#fff' },
  stickyBar: { backgroundColor: theme.cream, borderTopWidth: 1, borderTopColor: theme.line, paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  summary: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 14, gap: 4 },
  summaryLabel: { fontFamily: fonts.semiBold, fontSize: 14, color: theme.ink },
});

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme, fonts } from '../theme';
import { formatINR } from '../lib/pricing';

export function Stepper({ qty, onMinus, onPlus }: { qty: number; onMinus: () => void; onPlus: () => void }) {
  if (qty === 0) {
    return (
      <Pressable onPress={onPlus} style={styles.addBtn} accessibilityRole="button" accessibilityLabel="Add item">
        <Text style={styles.addBtnText}>+ Add</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.stepper}>
      <Pressable onPress={onMinus} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel="Remove one">
        <Text style={styles.stepBtnText}>−</Text>
      </Pressable>
      <Text style={styles.qty}>{qty}</Text>
      <Pressable onPress={onPlus} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel="Add one">
        <Text style={styles.stepBtnText}>+</Text>
      </Pressable>
    </View>
  );
}

export function PriceTag({ price, xtraPrice, unit }: { price: number; xtraPrice?: number | null; unit: string }) {
  return (
    <View>
      <Text style={styles.price}>{formatINR(price)} <Text style={styles.unit}>{unit}</Text></Text>
      {xtraPrice != null ? <Text style={styles.xtra}>XtraSaver {formatINR(xtraPrice)}</Text> : null}
    </View>
  );
}

export function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[styles.primary, disabled && styles.primaryDisabled]} accessibilityRole="button">
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

// Premium empty / zero state: one clear message + one clear next step.
// Used for empty basket, no orders, no search results — never fake data.
// No brand badge pill here: the header already carries the brand (L-16).
export function EmptyState({ title, body, actionLabel, onAction }: { title: string; body: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
      {actionLabel && onAction ? (
        <View style={styles.emptyAction}>
          <PrimaryButton label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  addBtn: { backgroundColor: theme.green, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  addBtnText: { color: '#fff', fontFamily: fonts.bold, fontSize: 14 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.green, borderRadius: 999, padding: 4 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { color: '#fff', fontSize: 20, fontFamily: fonts.bold },
  qty: { color: '#fff', fontFamily: fonts.bold, minWidth: 24, textAlign: 'center' },
  price: { fontFamily: fonts.bold, color: theme.ink, fontSize: 15 },
  unit: { fontFamily: fonts.regular, color: theme.muted, fontSize: 12 },
  xtra: { fontFamily: fonts.medium, color: theme.green, fontSize: 12, marginTop: 2 },
  primary: { backgroundColor: theme.green, borderRadius: 14, minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryDisabled: { opacity: 0.45 },
  primaryText: { color: '#fff', fontFamily: fonts.bold, fontSize: 16 },
  sectionTitle: { fontFamily: fonts.extraBold, fontSize: 18, color: theme.ink, marginTop: 20, marginBottom: 10 },
  emptyCard: { backgroundColor: theme.creamCard, borderRadius: theme.radiusLg, borderWidth: 1, borderColor: theme.line, padding: theme.space.xl, alignItems: 'center' },
  emptyTitle: { fontFamily: fonts.extraBold, fontSize: 18, color: theme.ink, textAlign: 'center' },
  emptyBody: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted, textAlign: 'center', marginTop: theme.space.sm, lineHeight: 20 },
  emptyAction: { alignSelf: 'stretch', marginTop: theme.space.lg },
});

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { serviceBySlug } from '../../data/catalogue';
import { EmptyState, PriceTag, Stepper } from '../../components/ui';
import { formatINR } from '../../lib/pricing';
import { theme, fonts } from '../../theme';
import { useBasket } from '../../context/BasketContext';
import { basketKeyFor } from '../../lib/orders';
import type { Item } from '../../lib/types';

export default function ServiceScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const service = serviceBySlug(String(slug ?? ''));
  const insets = useSafeAreaInsets();
  const { add, setQty, qtyOf, totals } = useBasket();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string | null>(null);

  const groups = useMemo(() => {
    if (!service) return [];
    return Array.from(new Set(service.items.map((i) => i.group).filter(Boolean))) as string[];
  }, [service]);

  const visibleItems = useMemo(() => {
    if (!service) return [];
    return service.items.filter((i) =>
      (!group || i.group === group) && i.name.toLowerCase().includes(query.trim().toLowerCase()));
  }, [service, group, query]);

  if (!service) {
    return <View style={styles.center}><Text style={styles.muted}>Service not found.</Text></View>;
  }

  const renderPriceRow = (item: Item, variantName: string | null, price: number, xtraPrice: number | null | undefined, label: string, note?: string | null, divided?: boolean) => {
    const key = basketKeyFor(service.slug, item.group, item.name, variantName);
    const qty = qtyOf(key);
    return (
      <View key={key} style={[styles.row, divided && styles.rowDivided]}>
        <View style={styles.rowText}>
          <Text style={styles.itemName}>{label}</Text>
          {note ? <Text style={styles.note}>{note}</Text> : null}
          <PriceTag price={price} xtraPrice={xtraPrice} unit={service.unit} />
        </View>
        <Stepper
          qty={qty}
          onMinus={() => setQty(key, qty - 1)}
          onPlus={() => add({ key, serviceSlug: service.slug, serviceName: service.name, itemName: item.name, groupName: item.group ?? null, variantName, unit: service.unit, price, xtraPrice: xtraPrice ?? null })}
        />
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{service.name}</Text>
        <Text style={styles.tagline}>{service.tagline}</Text>
        <Text style={styles.muted}>{service.items.length} items · {service.unit} · from {formatINR(service.priceFrom)}</Text>

        <TextInput value={query} onChangeText={setQuery} placeholder="Search items" placeholderTextColor={theme.muted} style={styles.search} />

        {groups.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable onPress={() => setGroup(null)} style={[styles.chip, group === null && styles.chipActive]}><Text style={[styles.chipText, group === null && styles.chipTextActive]}>All</Text></Pressable>
            {groups.map((g) => (
              <Pressable key={g} onPress={() => setGroup(g)} style={[styles.chip, group === g && styles.chipActive]}><Text style={[styles.chipText, group === g && styles.chipTextActive]}>{g}</Text></Pressable>
            ))}
          </ScrollView>
        ) : null}

        {visibleItems.map((item) => (
          <View key={`${item.group ?? ''}|${item.name}`} style={styles.itemBlock}>
            {item.variants.length === 0
              ? renderPriceRow(item, null, item.price, item.xtraPrice, item.name)
              : item.variants.map((v, vi) => renderPriceRow(item, v.name, v.price, v.xtraPrice, `${item.name} — ${v.name}`, v.note, vi > 0))}
          </View>
        ))}
        {visibleItems.length === 0 ? (
          <EmptyState
            title="No items match your search"
            body="Try a different spelling, or clear the search to see the full price list for this service."
            actionLabel="Clear Search"
            onAction={() => { setQuery(''); setGroup(null); }}
          />
        ) : null}
      </ScrollView>

      {totals.itemCount > 0 ? (
        <Link href="/basket" asChild>
          <Pressable style={[styles.basketBar, { paddingBottom: 16 + insets.bottom }]} accessibilityRole="button">
            <Text style={styles.basketBarText}>{totals.itemCount} items · Estimated {formatINR(totals.estimatedTotal)}</Text>
            <Text style={styles.basketBarText}>View Basket →</Text>
          </Pressable>
        </Link>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  content: { padding: 16, paddingBottom: 32 },
  title: { fontFamily: fonts.extraBold, fontSize: 24, color: theme.ink },
  tagline: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted, marginTop: 4 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: 6 },
  search: { backgroundColor: '#fff', borderWidth: 1, borderColor: theme.line, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, marginTop: 14, fontFamily: fonts.regular, fontSize: 16, color: theme.ink },
  chipRow: { gap: 8, paddingVertical: 12 },
  chip: { borderWidth: 1, borderColor: theme.line, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  chipActive: { backgroundColor: theme.green, borderColor: theme.green },
  chipText: { fontFamily: fonts.medium, color: theme.ink, fontSize: 13 },
  chipTextActive: { color: '#fff' },
  itemBlock: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, marginBottom: 10, paddingHorizontal: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 12 },
  // Divider between variant rows inside one item card (M-28).
  rowDivided: { borderTopWidth: 1, borderTopColor: theme.line },
  rowText: { flex: 1 },
  itemName: { fontFamily: fonts.semiBold, fontSize: 15, color: theme.ink },
  note: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted, marginTop: 2 },
  basketBar: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: theme.greenDark, padding: 16, minHeight: 56 },
  basketBarText: { color: '#fff', fontFamily: fonts.bold, fontSize: 14 },
});

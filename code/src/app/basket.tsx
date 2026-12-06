import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { EmptyState, PrimaryButton, Stepper } from '../components/ui';
import { formatINR, resolvePromoFromList, XTRA_THRESHOLD } from '../lib/pricing';
import { computeOfferEligibility, estimateForOrder } from '../lib/orders';
import { istDateISO } from '../lib/slots';
import { theme, fonts } from '../theme';
import { useBasket } from '../context/BasketContext';
import { useAuth } from '../context/AuthContext';
import { store } from '../lib/store';
import { loadToggles } from '../components/settings';

export default function BasketScreen() {
  const { lines, setQty, promo: basketPromo, setPromo: setBasketPromo } = useBasket();
  const { session } = useAuth();
  const [promo, setPromo] = useState('');
  const [promoMsg, setPromoMsg] = useState('');
  // H-01: FLAT 50% eligibility comes from order history — never a manual toggle.
  const [offerEligible, setOfferEligible] = useState(false);

  useEffect(() => {
    (async () => {
      if (!session) { setOfferEligible(false); return; }
      const prior = await store.getOrdersForPhone(session.phone);
      // H-03: admin offer toggle gates the offer everywhere (OFF = fully absent).
      const toggles = await loadToggles();
      setOfferEligible(toggles.offerActive && computeOfferEligibility(prior, istDateISO(new Date())).eligible);
    })();
  }, [session]);

  const applyPromo = async () => {
    // Promo codes are admin-created (Admin screen / backend promos table).
    // Promo / offer / XtraSaver never stack — the best single saving applies.
    // Resolution goes through the shared resolver (unique active match;
    // duplicates are rejected, never first-match guessed).
    const code = promo.trim().toUpperCase();
    if (!code) { setPromoMsg('Enter a promo code first.'); return; }
    const all = await store.getPromos();
    const resolved = resolvePromoFromList(code, all);
    if ('error' in resolved) { setBasketPromo(null); setPromoMsg(resolved.error); return; }
    setBasketPromo(resolved.promo);
    setPromoMsg(`Promo ${resolved.promo.code} applied (${resolved.promo.pct}% off). If XtraSaver or the first-3 offer saves more, the better price applies automatically.`);
  };

  if (lines.length === 0) {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Your basket is empty"
          body="Add items from any service to see your estimated bill. Free pickup and delivery across Jaipur, back in 24–48 hours."
          actionLabel="Browse Services"
          onAction={() => router.push('/')}
        />
      </View>
    );
  }

  // Display totals use the same history-based computation as booking (H-01).
  const totals = estimateForOrder(lines, offerEligible, basketPromo);
  const toXtra = XTRA_THRESHOLD - totals.regularTotal;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.step}>Step 1 of 3</Text>
      {lines.map((l) => (
        <View key={l.key} style={styles.lineCard}>
          <View style={styles.lineText}>
            <Text style={styles.lineName}>{l.groupName ? `${l.groupName} · ` : ''}{l.itemName}{l.variantName ? ` — ${l.variantName}` : ''}</Text>
            <Text style={styles.muted}>{l.serviceName} · {formatINR(l.price)} {l.unit}</Text>
          </View>
          <Stepper qty={l.qty} onMinus={() => setQty(l.key, l.qty - 1)} onPlus={() => setQty(l.key, l.qty + 1)} />
        </View>
      ))}

      <Text style={styles.note}>Offer, XtraSaver and promo codes never stack — whichever saves you most applies automatically. FLAT 50% OFF applies to your first 3 orders (cancelled orders do not count).</Text>

      <View style={styles.promoRow}>
        <TextInput value={promo} onChangeText={setPromo} placeholder="Promo code" placeholderTextColor={theme.muted} style={styles.promoInput} autoCapitalize="characters" />
        <Pressable onPress={applyPromo} style={styles.promoBtn} accessibilityRole="button"><Text style={styles.promoBtnText}>Apply</Text></Pressable>
      </View>
      {promoMsg ? <Text style={styles.note}>{promoMsg}</Text> : null}

      <View style={styles.summary}>
        <Row label="Regular total" value={formatINR(totals.regularTotal)} />
        {!totals.xtraApplied && toXtra > 0 ? <Text style={styles.note}>Add {formatINR(toXtra)} more to unlock XtraSaver prices.</Text> : null}
        <Row label="Applied saving" value={totals.appliedSavingLabel} />
        <Text style={styles.note}>Only one saving applies — the best one. Your final saving is confirmed at booking from your order history.</Text>
        {totals.smallOrderFee > 0 ? <Row label="Small-order fee (below ₹198)" value={formatINR(totals.smallOrderFee)} /> : null}
        <Row label="Delivery charge" value="FREE" green />
        <View style={styles.divider} />
        <Row label="Estimated total" value={formatINR(totals.estimatedTotal)} bold />
        <Text style={styles.note}>Your exact total is confirmed at pickup, when your clothes are counted.</Text>
      </View>

      <PrimaryButton label="Choose Pickup Slot →" onPress={() => router.push('/slots')} />
    </ScrollView>
  );
}

function Row({ label, value, bold, green }: { label: string; value: string; bold?: boolean; green?: boolean }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.summaryValue, bold && styles.bold, green && styles.green]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, padding: 16, justifyContent: 'center' },
  step: { fontFamily: fonts.bold, fontSize: 13, color: theme.green, marginBottom: 10 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: 4 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted, marginTop: 8, lineHeight: 17 },
  lineCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 14, marginBottom: 10 },
  lineText: { flex: 1 },
  lineName: { fontFamily: fonts.semiBold, fontSize: 15, color: theme.ink },
  promoRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  promoInput: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: theme.line, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontFamily: fonts.regular, fontSize: 16, color: theme.ink },
  promoBtn: { backgroundColor: theme.green, borderRadius: 12, paddingHorizontal: 18, minHeight: 48, justifyContent: 'center' },
  promoBtnText: { color: '#fff', fontFamily: fonts.bold },
  summary: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 16, marginVertical: 16 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, gap: 12 },
  summaryLabel: { fontFamily: fonts.regular, fontSize: 14, color: theme.ink, flex: 1 },
  summaryValue: { fontFamily: fonts.medium, fontSize: 14, color: theme.ink },
  bold: { fontFamily: fonts.extraBold, fontSize: 16 },
  green: { color: theme.green },
  divider: { height: 1, backgroundColor: theme.line, marginVertical: 8 },
});

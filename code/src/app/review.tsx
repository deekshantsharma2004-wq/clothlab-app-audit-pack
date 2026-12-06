import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { PrimaryButton } from '../components/ui';
import { formatINR, resolvePromoFromList, type BasketTotals, type Promo } from '../lib/pricing';
import { estimatedDeliveryLabel, istDateISO, istMinutes, isValidPickupSlot } from '../lib/slots';
import { services } from '../data/catalogue';
import { computeOfferEligibility, estimateForOrder, isValidPinFormat, makeIdempotencyKey, makeOrderCode, resolveBasketLines, type Order } from '../lib/orders';
import { buildCreateOrderPayload, type PaymentMethod } from '../lib/orderContract';
import { store, type Address } from '../lib/store';
import { config, isServiceablePin } from '../lib/config';
import { useAuth } from '../context/AuthContext';
import { theme, fonts } from '../theme';
import { useBasket } from '../context/BasketContext';
import { loadToggles } from '../components/settings';

export default function ReviewScreen() {
  const { lines, slot, clear, promo: basketPromo } = useBasket();
  const { session } = useAuth();
  const [placed, setPlaced] = useState<Order | null>(null);
  const [address, setAddress] = useState('');
  const [pin, setPin] = useState('');
  const [name, setName] = useState('');
  const [saved, setSaved] = useState<Address[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash-on-delivery');
  // H-01 single source of truth: display totals are computed from order
  // history + catalogue-resolved lines + re-validated promo — exactly the
  // computation booking performs. Displayed total == saved total.
  const [offerEligible, setOfferEligible] = useState(false);
  const [validatedPromo, setValidatedPromo] = useState<Promo | null>(null);
  const [promoNote, setPromoNote] = useState('');

  useEffect(() => {
    (async () => {
      if (!session) return;
      const profile = (await store.getProfiles()).find((p) => p.phone === session.phone);
      if (profile?.name) setName(profile.name);
      const addrs = await store.getAddresses(session.phone);
      setSaved(addrs);
      if (addrs[0]) { setAddress(addrs[0].address); setPin(addrs[0].pin); }
      const prior = await store.getOrdersForPhone(session.phone);
      // H-03: admin offer toggle gates display too (OFF = fully absent).
      const toggles = await loadToggles();
      setOfferEligible(toggles.offerActive && computeOfferEligibility(prior, istDateISO(new Date())).eligible);
      // H-10: promo is re-validated against the stored list for display too.
      if (basketPromo?.code) {
        const resolved = resolvePromoFromList(basketPromo.code, await store.getPromos());
        if ('promo' in resolved) { setValidatedPromo(resolved.promo); setPromoNote(''); }
        else { setValidatedPromo(null); setPromoNote(`Promo ${basketPromo.code} is no longer valid and was removed.`); }
      } else {
        setValidatedPromo(null);
      }
    })();
  }, [session, basketPromo]);

  const displayLines = useMemo(() => {
    const resolved = resolveBasketLines(services, lines.map((l) => ({ key: l.key, qty: l.qty })));
    return resolved.lines ?? lines;
  }, [lines]);

  const totals: BasketTotals = useMemo(
    () => estimateForOrder(displayLines, offerEligible, validatedPromo),
    [displayLines, offerEligible, validatedPromo],
  );

  if (placed) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Pickup booked</Text>
        <Text style={styles.code}>{placed.code}</Text>
        <Text style={styles.muted}>Keep your order code safe for any questions. Pickup: {placed.pickupDate} · {placed.pickupSlot}. Estimated delivery: {slot ? estimatedDeliveryLabel(slot) : '24–48 hours'}. Pay by cash or UPI on delivery — no advance payment.</Text>
        <View style={{ marginTop: 16, alignSelf: 'stretch', gap: 10 }}>
          <PrimaryButton label="Track My Order" onPress={() => router.push(`/order/${placed.id}`)} />
          <PrimaryButton label="Back to Home" onPress={() => router.push('/')} />
        </View>
      </View>
    );
  }

  if (!session) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Log in to book</Text>
        <Text style={styles.muted}>Log in once with OTP on your mobile number to book a pickup. You stay logged in on this device.</Text>
        <View style={{ marginTop: 16, alignSelf: 'stretch' }}><PrimaryButton label="Log In with OTP" onPress={() => router.push('/login')} /></View>
      </View>
    );
  }

  const book = async () => {
    setError('');
    // M-04: guard in the handler itself, not only via a disabled button.
    if (lines.length === 0) { setError('Your basket is empty — add items before booking.'); return; }
    if (!slot) { setError('Choose a pickup slot first.'); return; }
    // Revalidate at booking time: stale/past slot, or beyond the 4-day window (M-05).
    if (!isValidPickupSlot(slot.dateISO, slot.timeLabel, istDateISO(new Date()), istMinutes(new Date()))) { setError('That pickup slot is no longer available — please choose a new slot.'); return; }
    if (!address.trim()) { setError('Enter your pickup address.'); return; }
    // H-02: 6-digit format always; serviceable-list membership only when the
    // founder list is configured (empty list = format-only, pilot-safe).
    if (!isValidPinFormat(pin)) { setError('Enter a valid 6-digit PIN code.'); return; }
    if (config.serviceablePins.length > 0 && !isServiceablePin(pin)) { setError('This PIN is outside our current service area (Jaipur within 20 km).'); return; }
    setBusy(true);

    const rawItems = lines.map((l) => ({ key: l.key, qty: l.qty }));
    // L-03: idempotency key is stable per basket+slot+customer (not per mount).
    const idempotencyKey = makeIdempotencyKey(session.phone, rawItems, slot.dateISO, slot.timeLabel);
    // Duplicate attempt: return the existing order WITHOUT burning a sequence number.
    const prior = await store.getOrdersForPhone(session.phone);
    const existing = prior.find((o) => o.idempotencyKey === idempotencyKey);
    if (existing) { setBusy(false); setPlaced(existing); clear(); return; }

    // C-03 contract: the booking request carries item keys + qty + slot +
    // address + promo code + idempotency key only — never prices/totals/status.
    const built = buildCreateOrderPayload({
      idempotencyKey,
      items: rawItems,
      pickupDate: slot.dateISO,
      pickupSlot: slot.timeLabel,
      address,
      pin,
      customerName: name,
      promoCode: basketPromo?.code ?? null,
      paymentMethod,
    });
    if ('error' in built) { setBusy(false); setError(built.error); return; }
    const payload = built.payload;

    // Local order creation resolves everything from the catalogue — the same
    // job the server RPC `create_order` will do at backend connect.
    const resolved = resolveBasketLines(services, payload.items);
    if (resolved.error || !resolved.lines) { setBusy(false); setError(resolved.error ?? 'Basket error.'); return; }
    // H-03: booking honours the admin offer toggle exactly like display (H-01).
    const toggles = await loadToggles();
    const { eligible: historyEligible, excluded } = computeOfferEligibility(prior, istDateISO(new Date()));
    const eligible = toggles.offerActive && historyEligible;
    // H-10: re-validate the promo code against the stored list at booking.
    let bookingPromo: Promo | null = null;
    if (payload.promo_code) {
      const rp = resolvePromoFromList(payload.promo_code, await store.getPromos());
      if ('error' in rp) { setBusy(false); setError(rp.error); return; }
      bookingPromo = rp.promo;
    }
    const finalTotals = estimateForOrder(resolved.lines, eligible, bookingPromo);
    const seq = await store.nextSeq();
    const order: Order = {
      id: `ord_${Date.now()}_${seq}`,
      code: makeOrderCode(seq),
      idempotencyKey: payload.idempotency_key,
      customerPhone: session.phone,
      customerName: payload.customer_name,
      address: payload.address,
      pin: payload.pin,
      lines: resolved.lines.map((l) => ({ ...l, basePrice: l.price, appliedPrice: finalTotals.winner === 'xtraSaver' && l.xtraPrice != null ? l.xtraPrice : l.price, lineTotal: (finalTotals.winner === 'xtraSaver' && l.xtraPrice != null ? l.xtraPrice : l.price) * l.qty })),
      regularTotal: finalTotals.regularTotal,
      savingLabel: finalTotals.appliedSavingLabel,
      smallOrderFee: finalTotals.smallOrderFee,
      estimatedTotal: finalTotals.estimatedTotal,
      finalTotal: null,
      finalBillApproved: null,
      promoCode: finalTotals.promo?.code ?? null,
      // M-02: the flag records FLAT 50% actually applied to THIS order.
      offerFirst3: finalTotals.winner === 'offer',
      offerExcluded: excluded,
      pickupDate: payload.pickup_date,
      pickupSlot: payload.pickup_slot,
      status: 'new',
      history: [{ status: 'new', at: new Date().toISOString() }],
      partnerId: null,
      paymentMethod: payload.payment_method,
      createdAt: new Date().toISOString(),
    };
    const savedOrder = await store.saveOrder(order); // idempotent
    await store.logAudit(session.phone, 'order_placed', savedOrder.code);
    setBusy(false);
    setPlaced(savedOrder);
    clear();
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.step}>Step 3 of 3</Text>
      <Text style={styles.title}>Review your pickup</Text>

      <View style={styles.card}>
        {displayLines.map((l) => (
          <View key={l.key} style={styles.row}>
            <Text style={styles.rowLabel}>{l.groupName ? `${l.groupName} · ` : ''}{l.itemName}{l.variantName ? ` — ${l.variantName}` : ''} × {l.qty}{l.unit !== 'per piece' ? ` (${l.unit})` : ''}</Text>
            <Text style={styles.rowValue}>{formatINR(l.price * l.qty)}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.row}><Text style={styles.rowLabel}>Applied saving</Text><Text style={styles.rowValue}>{totals.appliedSavingLabel}</Text></View>
        {promoNote ? <Text style={styles.note}>{promoNote}</Text> : null}
        {totals.smallOrderFee > 0 ? <View style={styles.row}><Text style={styles.rowLabel}>Small-order fee</Text><Text style={styles.rowValue}>{formatINR(totals.smallOrderFee)}</Text></View> : null}
        <View style={styles.row}><Text style={styles.rowLabel}>Delivery charge</Text><Text style={styles.rowValue}>FREE</Text></View>
        <View style={styles.divider} />
        <View style={styles.row}><Text style={styles.bold}>Estimated total</Text><Text style={styles.bold}>{formatINR(totals.estimatedTotal)}</Text></View>
        <Text style={styles.note}>Your exact total is confirmed at pickup, when your clothes are counted. Pay by cash or UPI on delivery.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Payment on delivery</Text>
        <View style={styles.payRow}>
          <Pressable onPress={() => setPaymentMethod('cash-on-delivery')} style={[styles.payBtn, paymentMethod === 'cash-on-delivery' && styles.payBtnActive]} accessibilityRole="button">
            <Text style={[styles.payBtnText, paymentMethod === 'cash-on-delivery' && styles.payBtnTextActive]}>Cash</Text>
          </Pressable>
          <Pressable onPress={() => setPaymentMethod('upi-on-delivery')} style={[styles.payBtn, paymentMethod === 'upi-on-delivery' && styles.payBtnActive]} accessibilityRole="button">
            <Text style={[styles.payBtnText, paymentMethod === 'upi-on-delivery' && styles.payBtnTextActive]}>UPI</Text>
          </Pressable>
        </View>
        <Text style={styles.note}>Pay when your clothes are delivered back — no advance payment.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Pickup slot</Text>
        {slot ? (<><Text style={styles.rowLabel}>{slot.dateLabel}, {slot.timeLabel}</Text><Text style={styles.note}>Estimated delivery: {estimatedDeliveryLabel(slot)}</Text></>) : <Text style={styles.rowLabel}>No slot selected yet.</Text>}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Pickup address</Text>
        {saved.length > 0 ? <Text style={styles.note}>Using your saved address — edit below if needed.</Text> : null}
        <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={theme.muted} style={styles.input} />
        <TextInput value={address} onChangeText={setAddress} placeholder="Full address in Jaipur" placeholderTextColor={theme.muted} style={styles.input} />
        <TextInput value={pin} onChangeText={setPin} placeholder="PIN code" placeholderTextColor={theme.muted} keyboardType="number-pad" maxLength={6} style={styles.input} />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <PrimaryButton label={busy ? 'Booking…' : 'Book Pickup'} disabled={busy || lines.length === 0 || !slot} onPress={book} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, padding: 16, justifyContent: 'center' },
  step: { fontFamily: fonts.bold, fontSize: 13, color: theme.green, marginBottom: 8 },
  title: { fontFamily: fonts.extraBold, fontSize: 22, color: theme.ink },
  code: { fontFamily: fonts.extraBold, fontSize: 30, color: theme.green, marginTop: 8 },
  muted: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted, marginTop: 8, lineHeight: 20 },
  card: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 16, marginVertical: 12 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, color: theme.ink, marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 },
  rowLabel: { fontFamily: fonts.regular, fontSize: 14, color: theme.ink, flex: 1 },
  rowValue: { fontFamily: fonts.medium, fontSize: 14, color: theme.ink },
  bold: { fontFamily: fonts.extraBold, fontSize: 16, color: theme.ink },
  divider: { height: 1, backgroundColor: theme.line, marginVertical: 8 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted, marginTop: 8, lineHeight: 17 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: theme.line, borderRadius: 12, paddingHorizontal: 14, minHeight: 50, fontFamily: fonts.regular, fontSize: 16, color: theme.ink, marginTop: 10 },
  error: { fontFamily: fonts.medium, fontSize: 13, color: '#B3261E', marginBottom: 10 },
  payRow: { flexDirection: 'row', gap: 10 },
  payBtn: { flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: theme.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  payBtnActive: { backgroundColor: theme.green, borderColor: theme.green },
  payBtnText: { fontFamily: fonts.bold, fontSize: 15, color: theme.ink },
  payBtnTextActive: { color: '#fff' },
});

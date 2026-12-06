import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { Link } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { catalogue, services } from '../data/catalogue';
import { formatINR } from '../lib/pricing';
import { SectionTitle } from '../components/ui';
import { DEFAULT_TOGGLES, normalizeToggles, type AppToggles } from '../components/settings';
import { theme, fonts } from '../theme';
import { useBasket } from '../context/BasketContext';
import { useAuth } from '../context/AuthContext';
import { store } from '../lib/store';

export default function HomeScreen() {
  const { totals } = useBasket();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const servicesY = useRef(0);
  const [toggles, setToggles] = useState<AppToggles>(DEFAULT_TOGGLES);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Read admin toggles through the store settings API; normalize so a
      // malformed blob can never crash Home or hide features by accident.
      const settings = await store.getSettings(DEFAULT_TOGGLES);
      if (!cancelled) setToggles(normalizeToggles(settings));
    })();
    return () => { cancelled = true; };
  }, []);
  // Offer banner is a booking-display surface: the admin offer toggle gates it.
  const offer = toggles.offerActive ? catalogue.offers[0] : undefined;
  const scrollToServices = () => scrollRef.current?.scrollTo({ y: Math.max(0, servicesY.current - 8), animated: true });
  return (
    <View style={styles.root}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.brand}>ClothLab</Text>
          <Text style={styles.heroLine}>Where fabric meets science</Text>
          <Text style={styles.heroSub}>Free pickup & delivery across Jaipur · Back in 24–48 hours</Text>
          <Pressable onPress={scrollToServices} style={styles.heroCta} accessibilityRole="button">
            <Text style={styles.heroCtaText}>Book a Pickup</Text>
          </Pressable>
          {offer ? (
            <View style={styles.offerBanner}>
              <Text style={styles.offerTitle}>{offer.title}</Text>
              <Text style={styles.offerSub}>{offer.description}</Text>
            </View>
          ) : null}
        </View>

        <View onLayout={(e) => { servicesY.current = e.nativeEvent.layout.y; }}>
          <SectionTitle>Our Services</SectionTitle>
        </View>
        {services.map((s) => (
          <Link key={s.slug} href={`/service/${s.slug}`} asChild>
            <Pressable style={styles.card} accessibilityRole="button">
              <View style={styles.cardRow}>
                <View style={styles.serviceMark}>
                  <Text style={styles.serviceMarkText}>{s.name.charAt(0)}</Text>
                </View>
                <View style={styles.cardText}>
                  <Text style={styles.cardName}>{s.name}</Text>
                  <Text style={styles.cardLine}>{s.cardLine ?? s.tagline}</Text>
                </View>
                <View style={styles.priceBox}>
                  <Text style={styles.from}>from</Text>
                  <Text style={styles.priceFrom}>{formatINR(s.priceFrom)}</Text>
                  <Text style={styles.unit}>{s.unit}</Text>
                </View>
              </View>
            </Pressable>
          </Link>
        ))}

        {(toggles.calculator || toggles.stainGuide) ? <SectionTitle>Helpful Tools</SectionTitle> : null}
        {(toggles.calculator || toggles.stainGuide) ? (
          <View style={styles.toolRow}>
            {toggles.calculator ? (
              <Link href="/calculator" asChild>
                <Pressable style={styles.toolCard} accessibilityRole="button">
                  <Text style={styles.toolName}>Price Calculator</Text>
                  <Text style={styles.toolSub}>Estimate your bill</Text>
                </Pressable>
              </Link>
            ) : null}
            {toggles.stainGuide ? (
              <Link href="/stain-guide" asChild>
                <Pressable style={styles.toolCard} accessibilityRole="button">
                  <Text style={styles.toolName}>Stain Guide</Text>
                  <Text style={styles.toolSub}>Care tips by stain</Text>
                </Pressable>
              </Link>
            ) : null}
          </View>
        ) : null}

        <SectionTitle>Your Account</SectionTitle>
        <View style={styles.toolRow}>
          <Link href={session ? '/account' : '/login'} asChild>
            <Pressable style={styles.toolCard} accessibilityRole="button">
              <Text style={styles.toolName}>{session ? 'My Account' : 'Log In with OTP'}</Text>
              <Text style={styles.toolSub}>{session ? 'Profile, addresses, data' : 'Book pickups faster'}</Text>
            </Pressable>
          </Link>
          <Link href="/my-orders" asChild>
            <Pressable style={styles.toolCard} accessibilityRole="button">
              <Text style={styles.toolName}>My Orders</Text>
              <Text style={styles.toolSub}>Track status · repeat order</Text>
            </Pressable>
          </Link>
        </View>
        <Link href="/support" asChild>
          <Pressable style={styles.toolWide} accessibilityRole="button">
            <Text style={styles.toolName}>Help & Support</Text>
            <Text style={styles.toolSub}>Email, FAQs and policies</Text>
          </Pressable>
        </Link>

        <Text style={styles.note}>{catalogue.settings.priceCaveat}</Text>
        <Text style={styles.note}>Service area: {catalogue.settings.serviceArea}</Text>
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
  content: { padding: 16, paddingBottom: 32 },
  hero: { backgroundColor: theme.green, borderRadius: theme.radius, padding: 20 },
  brand: { color: '#fff', fontFamily: fonts.extraBold, fontSize: 28 },
  heroLine: { color: '#fff', fontFamily: fonts.medium, fontSize: 15, marginTop: 4 },
  heroSub: { color: '#DDE8DF', fontFamily: fonts.regular, fontSize: 13, marginTop: 8, lineHeight: 19 },
  heroCta: { backgroundColor: '#fff', borderRadius: 12, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 16, paddingHorizontal: 16 },
  heroCtaText: { color: theme.green, fontFamily: fonts.extraBold, fontSize: 15 },
  offerBanner: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginTop: 12 },
  offerTitle: { color: theme.green, fontFamily: fonts.extraBold, fontSize: 16 },
  offerSub: { color: theme.muted, fontFamily: fonts.medium, fontSize: 13, marginTop: 2 },
  card: { backgroundColor: theme.creamCard, borderRadius: theme.radius, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: theme.line, minHeight: 72 },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  serviceMark: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.cream, borderWidth: 1, borderColor: theme.line, alignItems: 'center', justifyContent: 'center' },
  serviceMarkText: { fontFamily: fonts.extraBold, fontSize: 18, color: theme.green },
  cardText: { flex: 1 },
  cardName: { fontFamily: fonts.bold, fontSize: 16, color: theme.ink },
  cardLine: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: 3 },
  priceBox: { alignItems: 'flex-end' },
  from: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted },
  priceFrom: { fontFamily: fonts.extraBold, fontSize: 17, color: theme.green },
  unit: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted },
  toolRow: { flexDirection: 'row', gap: 10 },
  toolCard: { flex: 1, backgroundColor: theme.creamCard, borderRadius: theme.radius, padding: 14, borderWidth: 1, borderColor: theme.line, minHeight: 72 },
  toolWide: { backgroundColor: theme.creamCard, borderRadius: theme.radius, padding: 14, borderWidth: 1, borderColor: theme.line, marginTop: 10, minHeight: 64 },
  toolName: { fontFamily: fonts.bold, fontSize: 14, color: theme.ink },
  toolSub: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted, marginTop: 3 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: theme.muted, marginTop: 14, lineHeight: 17 },
  basketBar: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: theme.greenDark, padding: 16, minHeight: 56 },
  basketBarText: { color: '#fff', fontFamily: fonts.bold, fontSize: 14 },
});

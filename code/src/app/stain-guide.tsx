import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { EmptyState } from '../components/ui';
import { loadToggles } from '../components/settings';
import { theme, fonts } from '../theme';

// General care guidance only. No medical/safety claims. Delicate or set-in stains
// are best handled by professional cleaning (Dry Cleaning service).
// Admin toggle OFF = this route renders no guide at all (H-03).
const GUIDES = [
  { stain: 'Tea & Coffee', tip: 'Blot, do not rub. Rinse with cold water from the back of the fabric, then wash as usual. Avoid hot water until the stain is out.' },
  { stain: 'Turmeric (Haldi)', tip: 'Scrape off excess, soak in cold water with a little detergent. Sunlight helps fade remaining colour on whites. Delicate fabrics: choose Dry Cleaning.' },
  { stain: 'Oil & Ghee', tip: 'Cover with talc or cornflour to absorb oil, brush off, then wash with detergent. Repeat before drying — heat sets oil stains.' },
  { stain: 'Ink', tip: 'Place a cloth under the stain and dab with a little rubbing alcohol on cotton fabrics. Test on a hidden corner first. Silk and wool: choose Dry Cleaning.' },
  { stain: 'Mud', tip: 'Let it dry fully, brush off, then wash. Washing wet mud spreads it deeper into the fabric.' },
  { stain: 'Sweat Marks', tip: 'Soak in warm water with detergent before washing. For collars, gently scrub with a soft brush. Avoid bleach on coloured fabrics.' },
];

export default function StainGuideScreen() {
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const toggles = await loadToggles();
      if (!cancelled) setEnabled(toggles.stainGuide);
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
          title="Stain guide is unavailable right now"
          body="For delicate or set-in stains, Dry Cleaning is the safe choice."
          actionLabel="Back to Home"
          onAction={() => router.replace('/')}
        />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.muted}>First-aid for common stains. When in doubt — especially for silk, wool and embroidered clothes — book Dry Cleaning and let us handle it.</Text>
      {GUIDES.map((g) => (
        <View key={g.stain} style={styles.card}>
          <Text style={styles.cardTitle}>{g.stain}</Text>
          <Text style={styles.cardBody}>{g.tip}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, padding: 16, justifyContent: 'center' },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: 6, lineHeight: 18 },
  card: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 16, marginTop: 12 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, color: theme.green },
  cardBody: { fontFamily: fonts.regular, fontSize: 14, color: theme.ink, marginTop: 6, lineHeight: 20 },
});

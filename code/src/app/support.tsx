import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { catalogue } from '../data/catalogue';
import { config } from '../lib/config';
import { theme, fonts } from '../theme';

export default function SupportScreen() {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.muted}>For any question about an order, a payment, or this app, email us with your order code — it serves as your reference number.</Text>

      <Pressable onPress={() => Linking.openURL(`mailto:${config.supportEmail}`)} style={styles.card} accessibilityRole="button">
        <Text style={styles.cardTitle}>Email support</Text>
        <Text style={styles.link}>{config.supportEmail}</Text>
      </Pressable>

      <Pressable onPress={() => Linking.openURL(catalogue.settings.instagram)} style={styles.card} accessibilityRole="button">
        <Text style={styles.cardTitle}>Instagram</Text>
        <Text style={styles.link}>@clothlab.jaipur</Text>
      </Pressable>

      {config.supportWhatsApp ? (
        <Pressable onPress={() => Linking.openURL(`https://wa.me/${config.supportWhatsApp}`)} style={styles.card} accessibilityRole="button">
          <Text style={styles.cardTitle}>WhatsApp</Text>
          <Text style={styles.link}>Chat with support</Text>
        </Pressable>
      ) : null}

      <View style={styles.warn}>
        <Text style={styles.warnText}>Safety: ClothLab will never ask for your OTP, UPI PIN, card number or CVV. If anyone asks, do not share — email us instead.</Text>
      </View>

      <Text style={styles.section}>Grievance</Text>
      <Text style={styles.muted}>For any complaint or grievance, email {config.supportEmail} with your order code. Your order code serves as your reference number, and we will review your complaint.</Text>

      <Text style={styles.section}>Policies</Text>
      <Link href="/legal" asChild><Pressable style={styles.card} accessibilityRole="button"><Text style={styles.cardTitle}>Privacy Policy · Terms · Cancellation & Refund →</Text></Pressable></Link>

      <Text style={styles.section}>Common Questions</Text>
      {catalogue.faqs.map((f) => (
        <View key={String(f.id)} style={styles.faq}>
          <Text style={styles.faqQ}>{f.question}</Text>
          <Text style={styles.faqA}>{f.answer}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  muted: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted, marginTop: 6, lineHeight: 20 },
  card: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 16, marginTop: 12, minHeight: 56, justifyContent: 'center' },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, color: theme.ink },
  link: { fontFamily: fonts.medium, fontSize: 14, color: theme.green, marginTop: 4 },
  warn: { backgroundColor: '#FFF4E0', borderRadius: 12, padding: 12, marginTop: 14 },
  warnText: { fontFamily: fonts.medium, fontSize: 13, color: '#6B4E00', lineHeight: 18 },
  section: { fontFamily: fonts.extraBold, fontSize: 17, color: theme.ink, marginTop: 20, marginBottom: 6 },
  faq: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 14, marginTop: 10 },
  faqQ: { fontFamily: fonts.semiBold, fontSize: 14, color: theme.ink },
  faqA: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, marginTop: 4, lineHeight: 18 },
});

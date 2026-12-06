import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { theme, fonts } from '../theme';

// Internal note (not shown to customers): policy wording is pending final
// founder legal approval (founder keep/remove decision 2026-11-29) and the
// grievance officer name/address is still to be provided by the founder.
// Customer-facing text below stays neutral and makes no specific promise
// (no re-clean, compensation multiple, or response-time commitment) until
// that approval lands. One consistent problem wording is used everywhere:
// "If something goes wrong, contact us with your order code and we will
// review your case."
const PRIVACY: [string, string][] = [
  ['What we collect', 'When you place an order in the ClothLab app, we collect your name, phone number, pickup address, the services and quantities you choose, and your pickup date and time slot. Your app account keeps the name and address you save. If you email us, we keep your email address and message. We do not collect payment card details — orders are paid by cash or UPI on delivery.'],
  ['Login with OTP', 'To log in, you enter your mobile number and we send you a one-time password (OTP) by SMS. Your phone number and the OTP are shared with our SMS provider only to deliver that message. A code expires in 10 minutes and expired OTP data is pruned.'],
  ['How we use it', 'Only to collect, clean and deliver your laundry, to contact you about your order (for example, to confirm pickup or the final amount after counting), and to improve our service.'],
  ['Who processes your data', 'We do not sell your personal information. We share your name, phone number and address only with the delivery partner handling your pickup and delivery, and only for that purpose. Processors include our SMS provider (OTP) and support inbox provider for emails you send us.'],
  ['How long we keep it', 'We keep your orders and account until you ask us to delete them. You can delete your account any time in the app (Account → Delete my account) or by emailing us — saved name and address are removed and you are signed out; order code, status and items stay as business records.'],
  ['Your choices', 'You can ask what information we hold about you, correct it in the app, export it (Account → Download my data), or delete your account.'],
  ['Grievance contact', 'Email clothlabdotin@gmail.com with your order code. Your order code serves as your reference number, and we will review your complaint.'],
];
const TERMS: [string, string][] = [
  ['The service', 'ClothLab provides laundry and dry-cleaning pickup, cleaning and delivery in Jaipur. By placing an order in the app, you agree to these terms.'],
  ['Pricing', 'Prices are visible in the app before you order. Every item is priced on the published list — your exact total is confirmed at pickup, when your clothes are counted.'],
  ['Payment', 'You pay when your order is delivered — by cash or UPI. No advance payment, no card details in the app.'],
  ['Garment care & claims', 'If something goes wrong, contact us with your order code and we will review your case. Please tell us as soon as you can after delivery so we can check the order details.'],
  ['Before handover', 'Please empty pockets before pickup and point out delicate fabrics or existing damage at pickup.'],
  ['Eligibility & law', 'You must be 18 or older to place an order. Governed by the laws of India; courts in Jaipur, Rajasthan.'],
];
const REFUND: [string, string][] = [
  ['Cancelling or rescheduling', 'Cancel free in the app before pickup, or email us with your order code. Once garments are collected and cleaning has started, the order cannot be cancelled.'],
  ['Payments and refunds', 'Orders are paid by cash or UPI on delivery, so there is normally nothing to refund in advance.'],
  ['Problems with your clothes', 'If something goes wrong, contact us with your order code and we will review your case.'],
];

export default function LegalScreen() {
  const [tab, setTab] = useState<'privacy' | 'terms' | 'refund'>('privacy');
  const data = tab === 'privacy' ? PRIVACY : tab === 'terms' ? TERMS : REFUND;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.tabs}>
        {(['privacy', 'terms', 'refund'] as const).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabActive]} accessibilityRole="button">
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t === 'privacy' ? 'Privacy' : t === 'terms' ? 'Terms' : 'Refund'}</Text>
          </Pressable>
        ))}
      </View>
      {data.map(([h, b]) => (
        <View key={h} style={styles.block}>
          <Text style={styles.h}>{h}</Text>
          <Text style={styles.body}>{b}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { borderWidth: 1, borderColor: theme.line, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  tabActive: { backgroundColor: theme.green, borderColor: theme.green },
  tabText: { fontFamily: fonts.bold, fontSize: 13, color: theme.ink },
  tabTextActive: { color: '#fff' },
  block: { marginTop: 16 },
  h: { fontFamily: fonts.bold, fontSize: 15, color: theme.ink },
  body: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted, marginTop: 4, lineHeight: 20 },
});

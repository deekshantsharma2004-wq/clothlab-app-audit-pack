import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme, fonts } from '../../theme';
import { Panel, PanelHead, Pill } from './shared';

// Social & Automation — connect-ready, honestly not connected.
// Every card says what the founder connects once, and what becomes
// automatic after that. No account is linked yet, no analytics exist yet,
// and no phone number is shown anywhere.
const CARDS: {
  name: string;
  status: string;
  connectStep: string;
  afterConnect: string;
}[] = [
  {
    name: 'Meta — Facebook & Instagram',
    status: 'Setup pending',
    connectStep: 'Connect once: link the ClothLab Facebook Page and Instagram Professional account in Meta Business Suite.',
    afterConnect: 'After connecting: posts for both can be scheduled from one place, and Page/Instagram insights will show here.',
  },
  {
    name: 'WhatsApp Business',
    status: 'Setup pending',
    connectStep: 'Connect once: verify the business in Meta, register the WhatsApp number, and approve message templates. The publish decision for the number is still pending.',
    afterConnect: 'After connecting: customers who opt in get automatic order updates (pickup scheduled, picked up, ready, out for delivery). Nothing sends without opt-in.',
  },
  {
    name: 'LinkedIn',
    status: 'Setup pending',
    connectStep: 'Connect once: create the ClothLab Company Page.',
    afterConnect: 'After connecting: company updates can be posted manually. LinkedIn has low lead value for a Jaipur laundry — kept for brand presence only.',
  },
];

export function SocialScreen() {
  return (
    <View>
      <Panel hero>
        <PanelHead title="Social & Automation" aside="Nothing connected yet" />
        <Text style={styles.line}>These channels are prepared but not live. Each one needs a single founder connect step; after that, the listed work becomes automatic. Until then, this screen shows setup status only — no posts, no messages, no analytics.</Text>
      </Panel>

      {CARDS.map((c) => (
        <Panel key={c.name}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>{c.name}</Text>
            <Pill label={c.status} tone="warn" />
          </View>
          <Text style={[styles.line, { marginTop: theme.space.sm }]}>{c.connectStep}</Text>
          <Text style={[styles.line, { marginTop: theme.space.sm }]}>{c.afterConnect}</Text>
          <View style={styles.analyticsEmpty}>
            <Text style={styles.analyticsTitle}>Connect to see analytics</Text>
            <Text style={styles.muted}>No numbers exist until this channel is connected.</Text>
          </View>
        </Panel>
      ))}

      <Panel>
        <PanelHead title="Order automation" aside="Backend not connected" />
        <Text style={styles.line}>Automatic customer messages (SMS and WhatsApp order updates) start only after the backend, SMS provider and WhatsApp are connected and verified. Today, order updates are handled manually by operations.</Text>
        <View style={styles.checkGrid}>
          {[
            ['Database', 'Pending — orders are not stored on a server yet'],
            ['SMS / OTP', 'Pending — provider and DLT registration needed'],
            ['WhatsApp updates', 'Pending — opt-in required before any message'],
            ['Payments', 'Cash / UPI on delivery only — no online payment'],
          ].map(([b, s]) => (
            <View key={b} style={styles.checkCell}>
              <Text style={styles.checkTitle}>{b}</Text>
              <Text style={styles.muted}>{s}</Text>
            </View>
          ))}
        </View>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { fontFamily: fonts.regular, fontSize: 13.5, color: theme.ink, lineHeight: 19 },
  muted: { fontFamily: fonts.regular, fontSize: 12.5, color: theme.muted, marginTop: 2, lineHeight: 17 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.md, alignItems: 'center', flexWrap: 'wrap' },
  cardTitle: { fontFamily: fonts.bold, fontSize: 16, color: theme.ink },
  analyticsEmpty: { borderWidth: 1, borderColor: theme.line, borderStyle: 'dashed', borderRadius: theme.radius, padding: theme.space.lg, alignItems: 'center', marginTop: theme.space.md },
  analyticsTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: theme.ink },
  checkGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm, marginTop: theme.space.md },
  checkCell: { borderWidth: 1, borderColor: theme.line, borderRadius: theme.radiusSm, padding: theme.space.md, minWidth: 220, flexGrow: 1, flexBasis: '45%' },
  checkTitle: { fontFamily: fonts.bold, fontSize: 13.5, color: theme.ink, marginBottom: 2 },
});

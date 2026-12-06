import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { PrimaryButton } from '../components/ui';
import { isValidIndianMobile, normPhone, otpMode, requestOtp, type OtpMode } from '../lib/otp';
import { theme, fonts } from '../theme';

// Mode-aware copy (Guardian fix, Lane B 2026-12-06): the screen must never
// promise an SMS that cannot be sent. 'sms' only when a provider is
// configured; 'test' is the dev pilot (code shown on the next screen, no
// SMS sent); 'unavailable' is honest that login is still being set up.
const OTP_COPY: Record<OtpMode, string> = {
  sms: 'We will send a 6-digit code by SMS. You stay logged in on this device for up to 90 days.',
  test: 'Pilot test mode: no SMS is sent yet — your 6-digit code will be shown on the next screen. You stay logged in on this device for up to 90 days.',
  unavailable: 'Login is not available right now — SMS login is still being set up. Please try again later.',
};

export default function LoginScreen() {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setError('');
    if (!isValidIndianMobile(phone)) { setError('Enter a valid 10-digit mobile number.'); return; }
    setBusy(true);
    const res = await requestOtp(phone);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? 'Could not send OTP. Try again.'); return; }
    // M-15: the OTP code never travels in route params/URLs.
    router.push({ pathname: '/otp', params: { phone: normPhone(phone) } });
  };

  return (
    <View style={styles.content}>
      <Text style={styles.title}>Log in with OTP</Text>
      <Text style={styles.muted}>{OTP_COPY[otpMode()]}</Text>
      <TextInput value={phone} onChangeText={setPhone} placeholder="10-digit mobile number" placeholderTextColor={theme.muted} keyboardType="phone-pad" maxLength={13} style={styles.input} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <PrimaryButton label={busy ? 'Sending…' : 'Send OTP'} disabled={busy} onPress={send} />
      <View style={styles.warn}>
        <Text style={styles.warnText}>ClothLab will never ask for your OTP, UPI PIN, card number or CVV on a call, SMS or WhatsApp. Never share your OTP with anyone.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  title: { fontFamily: fonts.extraBold, fontSize: 24, color: theme.ink },
  muted: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted, lineHeight: 20 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: theme.line, borderRadius: 12, paddingHorizontal: 14, minHeight: 52, fontFamily: fonts.regular, fontSize: 16, color: theme.ink },
  error: { fontFamily: fonts.medium, fontSize: 13, color: '#B3261E' },
  warn: { backgroundColor: '#FFF4E0', borderRadius: 12, padding: 12 },
  warnText: { fontFamily: fonts.medium, fontSize: 13, color: '#6B4E00', lineHeight: 18 },
});

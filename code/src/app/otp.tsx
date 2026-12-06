import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { PrimaryButton } from '../components/ui';
import { getPilotTestCode, requestOtp, verifyOtp, OTP_RESEND_COOLDOWN_MS } from '../lib/otp';
import { store } from '../lib/store';
import { useAuth } from '../context/AuthContext';
import { theme, fonts } from '../theme';

export default function OtpScreen() {
  const params = useLocalSearchParams<{ phone: string }>();
  const phone = String(params.phone ?? '');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  // Dev-pilot only (undefined in every non-dev build — audit C-01/H-23).
  // Read from the in-memory holder, never from route params (M-15).
  const [testCode, setTestCode] = useState<string | undefined>(() => getPilotTestCode(phone));
  const [countdown, setCountdown] = useState(Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000));
  const { login } = useAuth();

  useEffect(() => {
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  const verify = async () => {
    setError('');
    const res = await verifyOtp(phone, code);
    if (!res.ok) { setError(res.error ?? 'Wrong code.'); return; }
    const profiles = await store.getProfiles();
    if (!profiles.find((p) => p.phone === phone)) {
      await store.upsertProfile({ phone, name: '', createdAt: new Date().toISOString() });
    }
    await login(phone, 'customer');
    router.replace('/account');
  };

  const resend = async () => {
    setError('');
    const res = await requestOtp(phone);
    if (!res.ok) { setError(res.error ?? 'Could not resend.'); return; }
    setTestCode(getPilotTestCode(phone));
    setCountdown(Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000));
  };

  return (
    <View style={styles.content}>
      <Text style={styles.title}>Enter OTP</Text>
      <Text style={styles.muted}>Sent to +91 {phone}. The code expires in 10 minutes.</Text>
      {testCode ? <Text style={styles.testNote}>Test mode (no SMS provider yet): your code is {testCode}</Text> : null}
      <TextInput value={code} onChangeText={setCode} placeholder="6-digit code" placeholderTextColor={theme.muted} keyboardType="number-pad" maxLength={6} style={styles.input} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <PrimaryButton label="Verify & Log In" onPress={verify} />
      <Pressable onPress={countdown === 0 ? resend : undefined} disabled={countdown > 0} accessibilityRole="button" style={styles.resendBtn}>
        <Text style={[styles.resend, countdown > 0 && styles.resendDisabled]}>{countdown > 0 ? `Resend code in ${countdown}s` : 'Resend code'}</Text>
      </Pressable>
      <Text style={styles.muted}>Never share your OTP with anyone. ClothLab staff will never ask for it.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  title: { fontFamily: fonts.extraBold, fontSize: 24, color: theme.ink },
  muted: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted, lineHeight: 20 },
  testNote: { fontFamily: fonts.bold, fontSize: 14, color: theme.green, backgroundColor: '#EAF3ED', borderRadius: 10, padding: 10 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: theme.line, borderRadius: 12, paddingHorizontal: 14, minHeight: 52, fontFamily: fonts.bold, fontSize: 20, letterSpacing: 4, color: theme.ink },
  error: { fontFamily: fonts.medium, fontSize: 13, color: '#B3261E' },
  resendBtn: { minHeight: 44, justifyContent: 'center' },
  resend: { fontFamily: fonts.bold, fontSize: 14, color: theme.green, textAlign: 'center', paddingVertical: 8 },
  resendDisabled: { color: theme.muted },
});

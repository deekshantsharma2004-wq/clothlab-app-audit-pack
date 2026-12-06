import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, router } from 'expo-router';
import { EmptyState, PrimaryButton } from '../components/ui';
import { store, type Address } from '../lib/store';
import { useAuth } from '../context/AuthContext';
import { config } from '../lib/config';
import { theme, fonts } from '../theme';

// Data export goes through store.exportMyDataFile(phone) (store lane, H-07):
// it writes a real JSON file and opens the share sheet when the native file
// modules are present. If no file could be written on this build, the full
// JSON text is shared instead — never a truncated on-screen preview.

export default function AccountScreen() {
  const { session, logout } = useAuth();
  const [name, setName] = useState('');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [label, setLabel] = useState('Home');
  const [address, setAddress] = useState('');
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');

  const phone = session?.phone ?? '';

  const load = async () => {
    if (!phone) return;
    const profile = (await store.getProfiles()).find((p) => p.phone === phone);
    setName(profile?.name ?? '');
    setAddresses(await store.getAddresses(phone));
  };

  // Load profile + addresses when the signed-in phone changes. State is
  // set only inside the async fetch (never synchronously in the effect),
  // and a cancelled flag drops stale results after unmount/phone change.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!phone) return;
      const profile = (await store.getProfiles()).find((p) => p.phone === phone);
      const addrs = await store.getAddresses(phone);
      if (cancelled) return;
      setName(profile?.name ?? '');
      setAddresses(addrs);
    })();
    return () => { cancelled = true; };
  }, [phone]);

  if (!session) {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Your account is ready when you are"
          body="Log in with OTP to see your orders, profile and saved addresses."
          actionLabel="Log In"
          onAction={() => router.push('/login')}
        />
      </View>
    );
  }

  const saveProfile = async () => {
    await store.upsertProfile({ phone, name: name.trim(), createdAt: new Date().toISOString() });
    setMsg('Profile saved.');
  };
  const addAddress = async () => {
    if (!address.trim()) { setMsg('Enter your address first.'); return; }
    await store.saveAddress({ id: `addr_${Date.now()}`, phone, label: label.trim() || 'Home', address: address.trim(), pin: pin.trim() });
    setAddress(''); setPin('');
    await load();
    setMsg('Address saved.');
  };
  const exportData = async () => {
    try {
      // exportMyDataFile returns the written file's URI, or the full JSON
      // text when the native file modules are not on this build yet.
      const ref = await store.exportMyDataFile(phone);
      if (/^(file:|content:|\/)/.test(ref)) {
        await Share.share({ url: ref, title: 'ClothLab — my data' });
      } else {
        await Share.share({ message: ref, title: 'ClothLab — my data' });
      }
      setMsg('Your data export is ready to save or share.');
    } catch {
      setMsg('Export could not be completed. Please try again.');
    }
  };
  const confirmDeleteAccount = () => {
    Alert.alert(
      'Delete my account?',
      'This removes your saved name, addresses and login from ClothLab. Order records stay as business records, as described in the Privacy Policy. This cannot be undone.',
      [
        { text: 'Keep my account', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await store.deleteAccount(phone);
            await logout();
            router.replace('/');
          },
        },
      ],
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.muted}>+91 {phone}</Text>

      <Link href="/my-orders" asChild><Pressable style={styles.navCard} accessibilityRole="button"><Text style={styles.navText}>My Orders →</Text></Pressable></Link>
      <Link href="/support" asChild><Pressable style={styles.navCard} accessibilityRole="button"><Text style={styles.navText}>Help & Support →</Text></Pressable></Link>
      <Link href="/legal" asChild><Pressable style={styles.navCard} accessibilityRole="button"><Text style={styles.navText}>Policies →</Text></Pressable></Link>

      <Text style={styles.label}>Your name</Text>
      <TextInput value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={theme.muted} style={styles.input} />
      <PrimaryButton label="Save Profile" onPress={saveProfile} />

      <Text style={styles.label}>Saved addresses</Text>
      {addresses.length === 0 ? <Text style={styles.muted}>Add an address below for faster booking.</Text> : addresses.map((a) => (
        <View key={a.id} style={styles.addrCard}>
          <Text style={styles.addrLabel}>{a.label}</Text>
          <Text style={styles.muted}>{a.address}{a.pin ? ` — ${a.pin}` : ''}</Text>
          <Pressable onPress={async () => { await store.deleteAddress(a.id); load(); }} style={styles.tapRow} accessibilityRole="button"><Text style={styles.deleteText}>Delete</Text></Pressable>
        </View>
      ))}
      <TextInput value={label} onChangeText={setLabel} placeholder="Label (Home / Office)" placeholderTextColor={theme.muted} style={styles.input} />
      <TextInput value={address} onChangeText={setAddress} placeholder="Full address in Jaipur" placeholderTextColor={theme.muted} style={styles.input} />
      <TextInput value={pin} onChangeText={setPin} placeholder="PIN code" placeholderTextColor={theme.muted} keyboardType="number-pad" maxLength={6} style={styles.input} />
      <Text style={styles.muted}>We serve {config.serviceAreaWording}.</Text>
      <PrimaryButton label="Save Address" onPress={addAddress} />
      {msg ? <Text style={styles.msg}>{msg}</Text> : null}

      <View style={styles.dangerZone}>
        <Pressable onPress={exportData} style={styles.tapRow} accessibilityRole="button"><Text style={styles.linkText}>Download my data (export)</Text></Pressable>
        <Pressable onPress={confirmDeleteAccount} style={styles.tapRow} accessibilityRole="button"><Text style={styles.deleteText}>Delete my account</Text></Pressable>
        <Text style={styles.muted}>Deleting removes your saved name, addresses and login. Order records stay as business records, as described in the Privacy Policy.</Text>
      </View>

      <PrimaryButton label="Log Out" onPress={async () => { await logout(); router.replace('/'); }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32, gap: 10 },
  center: { flex: 1, padding: 16, justifyContent: 'center' },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: theme.muted, lineHeight: 18 },
  label: { fontFamily: fonts.bold, fontSize: 14, color: theme.ink, marginTop: 12 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: theme.line, borderRadius: 12, paddingHorizontal: 14, minHeight: 50, fontFamily: fonts.regular, fontSize: 16, color: theme.ink },
  navCard: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, paddingHorizontal: 14, paddingVertical: 10, minHeight: 48, justifyContent: 'center' },
  navText: { fontFamily: fonts.bold, fontSize: 15, color: theme.green },
  addrCard: { backgroundColor: '#fff', borderRadius: theme.radius, borderWidth: 1, borderColor: theme.line, padding: 14, gap: 4 },
  addrLabel: { fontFamily: fonts.bold, fontSize: 14, color: theme.ink },
  deleteText: { fontFamily: fonts.bold, fontSize: 13, color: '#B3261E' },
  linkText: { fontFamily: fonts.bold, fontSize: 14, color: theme.green },
  msg: { fontFamily: fonts.medium, fontSize: 13, color: theme.green },
  dangerZone: { borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 16, gap: 4, marginTop: 8 },
  tapRow: { minHeight: 44, justifyContent: 'center' },
});

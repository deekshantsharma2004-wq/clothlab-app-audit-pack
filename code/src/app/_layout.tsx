import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { BasketProvider } from '../context/BasketContext';
import { AuthProvider } from '../context/AuthContext';
import { initSync } from '../lib/sync';
import { theme } from '../theme';

// Start observing store writes for the sync layer (MED-3). In local mode
// this only proves the hook path — the local store IS the truth and
// nothing is queued or sent anywhere.
initSync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
    <AuthProvider>
      <BasketProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerStyle: { backgroundColor: theme.cream }, headerTintColor: theme.green, headerTitleStyle: { fontFamily: 'PlusJakartaSans_700Bold' }, contentStyle: { backgroundColor: theme.cream } }}>
          <Stack.Screen name="index" options={{ title: 'ClothLab' }} />
          <Stack.Screen name="service/[slug]" options={{ title: 'Price List' }} />
          <Stack.Screen name="basket" options={{ title: 'Step 1 of 3 — Basket' }} />
          <Stack.Screen name="slots" options={{ title: 'Step 2 of 3 — Pickup Slot' }} />
          <Stack.Screen name="review" options={{ title: 'Step 3 of 3 — Review' }} />
          <Stack.Screen name="timeline" options={{ title: 'Order Timeline' }} />
          <Stack.Screen name="calculator" options={{ title: 'Price Calculator' }} />
          <Stack.Screen name="stain-guide" options={{ title: 'Stain Guide' }} />
          <Stack.Screen name="login" options={{ title: 'Log In' }} />
          <Stack.Screen name="otp" options={{ title: 'Verify OTP' }} />
          <Stack.Screen name="account" options={{ title: 'My Account' }} />
          <Stack.Screen name="my-orders" options={{ title: 'My Orders' }} />
          <Stack.Screen name="order/[id]" options={{ title: 'Order Details' }} />
          <Stack.Screen name="support" options={{ title: 'Help & Support' }} />
          <Stack.Screen name="legal" options={{ title: 'Policies' }} />
          <Stack.Screen name="admin" options={{ title: 'Admin — Operations' }} />
          <Stack.Screen name="partner" options={{ title: 'Partner' }} />
        </Stack>
      </BasketProvider>
    </AuthProvider>
    </SafeAreaProvider>
  );
}

import { useEffect, useState } from 'react';
import { AppState, View, ActivityIndicator, Text } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getDb } from '@/db/client';
import { AppProvider, useApp } from '@/theme/AppProvider';
import { configureNotificationHandler, ensureChannel, reconcileNotifications, startAutoReconcile } from '@/lib/notifications';

configureNotificationHandler();

function openFromNotification(resp: Notifications.NotificationResponse | null | undefined) {
  const url = resp?.notification.request.content.data?.url;
  if (typeof url === 'string' && url.startsWith('/')) setTimeout(() => router.push(url as any), 50);
}

function Shell() {
  const { ready, settings, colors, dark } = useApp();

  useEffect(() => {
    ensureChannel().catch(() => {});
    reconcileNotifications();
    const unsub = startAutoReconcile();
    const appSub = AppState.addEventListener('change', (s) => s === 'active' && reconcileNotifications());
    const respSub = Notifications.addNotificationResponseReceivedListener(openFromNotification);
    openFromNotification(Notifications.getLastNotificationResponse());
    return () => {
      unsub();
      appSub.remove();
      respSub.remove();
    };
  }, []);

  useEffect(() => {
    if (ready && !settings.onboarded) router.replace('/onboarding');
  }, [ready, settings.onboarded]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="quick-add" options={{ presentation: 'transparentModal', animation: 'fade' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [dbReady, setDbReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getDb()
      .then(() => setDbReady(true))
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);
  if (error) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ fontSize: 17, fontWeight: '600', marginBottom: 8 }}>Could not open your data</Text>
        <Text style={{ textAlign: 'center', color: '#666' }}>{error}</Text>
      </View>
    );
  }
  if (!dbReady) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F5F3EE' }}>
        <ActivityIndicator color="#5B7B6F" />
      </View>
    );
  }
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Shell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

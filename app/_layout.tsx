import * as AppleAuthentication from "expo-apple-authentication";
import { Platform } from "react-native";
import { ThemeProvider } from 'expo-router/react-navigation';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { NetworkStatusBanner } from '@/src/components/NetworkStatusBanner';
import { QueryProvider } from '@/src/providers/QueryProvider';
import { useAuthStore } from '@/src/store/authStore';
import { UrbanizeNavigationTheme } from '@/src/theme/theme';

export default function RootLayout() {
  const loadSession = useAuthStore(
    (state) => state.loadSession,
  );

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const subscription = AppleAuthentication.addRevokeListener(() => {
      void useAuthStore.getState().signOut();
    });
    return () => subscription.remove();
  }, []);

  return (
    <QueryProvider>
      <ThemeProvider value={UrbanizeNavigationTheme}>
        <NetworkStatusBanner />

        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="auth-required" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(legal)" />
          <Stack.Screen name="(citizen)" />
        </Stack>

        <StatusBar style="dark" />
      </ThemeProvider>
    </QueryProvider>
  );
}

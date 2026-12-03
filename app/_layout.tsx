import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '../src/theme/ThemeContext';
import { ToastProvider } from '../src/state/ToastContext';
import { AuthProvider, useAuth } from '../src/state/AuthContext';
import { ModeProvider, useAppMode } from '../src/state/ModeContext';
import { FitnessProvider } from '../src/state/FitnessContext';
import { LiveApi } from '../src/services/apiClient';
import { getNativePushToken, initNotificationsHandler } from '../src/services/notifications';
import { AppLockScreen } from '../src/components/AppLockScreen';
import { GlassToastPopup } from '../src/components/GlassToastPopup';
import { OfflineIndicatorBanner } from '../src/components/OfflineIndicatorBanner';
import { AppTourOverlay } from '../src/components/AppTourOverlay';
import { PrimaryButton } from '../src/components/PrimaryButton';
import { withReadTimeout } from '../src/utils/withReadTimeout';

initNotificationsHandler();

function RootNavigator() {
  const {
    user,
    profile,
    isLoading,
    hasCompletedWelcome,
    needsPasswordSetup,
    isLocked,
    refreshProfile,
    signOut,
  } = useAuth();
  const { appMode } = useAppMode();
  const { isDark, colors } = useTheme();
  const [profileRetrying, setProfileRetrying] = useState(false);
  const [profileError, setProfileError] = useState(false);
  const retryPending = useRef(false);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    const segmentList = segments as string[];
    const topSegment = segmentList[0];
    const subSegment = segmentList[1];

    if (!user) {
      if (!hasCompletedWelcome) {
        if (topSegment !== '(auth)' || subSegment !== 'welcome') {
          router.replace('/(auth)/welcome');
        }
      } else if (topSegment !== '(auth)' || subSegment === 'welcome') {
        router.replace('/(auth)/login');
      }
      return;
    }

    if (!profile) return;

    if (needsPasswordSetup) {
      if (topSegment !== '(auth)' || subSegment !== 'set-password') {
        router.replace('/(auth)/set-password');
      }
      return;
    }

    if (profile && !profile.isOnboarded) {
      if (topSegment !== '(onboarding)') {
        router.replace('/(onboarding)/setup');
      }
      return;
    }

    if (topSegment === '(auth)' || topSegment === '(onboarding)') {
      router.replace(appMode === 'DISCOVER' ? '/(tabs)/home' : '/(tabs)/tracker');
    }
  }, [
    user,
    profile,
    isLoading,
    hasCompletedWelcome,
    needsPasswordSetup,
    appMode,
    segments,
    router,
  ]);

  // Register push token when authenticated & onboarded
  useEffect(() => {
    if (!user || !profile?.isOnboarded) return;
    getNativePushToken()
      .then(async (token) => {
        if (token) {
          await LiveApi.registerDeviceToken(token).catch(() => {});
        }
      })
      .catch(() => {});
  }, [user?.uid, profile?.isOnboarded]);

  // Handle beyounge:// deep links
  useEffect(() => {
    const navigateDeepLink = (url: string | null) => {
      if (!url || !user || !profile?.isOnboarded) return;
      const parsed = Linking.parse(url);
      const rawPath = `${parsed.hostname || ''}/${parsed.path || ''}`.replace(/^\/+|\/+$/g, '');
      const parts = rawPath.split('/').filter(Boolean);
      const head = parts[0];
      const arg = parts[1];
      if (head === 'post' && arg) router.push({ pathname: '/post/[id]', params: { id: arg } });
      else if (head === 'chat' && arg) router.push({ pathname: '/chat/[uid]', params: { uid: arg } });
      else if (head === 'user' && arg) router.push({ pathname: '/user/[uid]', params: { uid: arg } });
      else if (head === 'live' && arg) router.push({ pathname: '/live/[roomName]', params: { roomName: arg } });
      else if (head === 'coach' && arg) router.push({ pathname: '/coach/[id]', params: { id: arg } });
      else if (head === 'privacy') router.push({ pathname: '/profile-sub', params: { screen: 'PRIVACY' } });
      else if (head === 'notifications') router.push({ pathname: '/profile-sub', params: { screen: 'NOTIFICATIONS' } });
    };

    Linking.getInitialURL().then(navigateDeepLink).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => navigateDeepLink(url));
    return () => sub.remove();
  }, [user?.uid, profile?.isOnboarded, router]);

  if (isLocked && user) {
    return (
      <View style={styles.root}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <AppLockScreen />
        <GlassToastPopup />
      </View>
    );
  }

  if (user && !profile && !isLoading) {
    return <View style={[styles.root, { backgroundColor: colors.background, justifyContent: 'center', padding: 24, gap: 16 }]}>
      <Text accessibilityLiveRegion="polite" style={{ color: colors.text, textAlign: 'center', fontSize: 16 }}>
        {profileError ? 'Still unable to load your profile. Check your connection and try again.' : 'Your profile could not be loaded.'}
      </Text>
      <PrimaryButton title="Try again" loading={profileRetrying} onPress={() => {
        if (retryPending.current) return;
        retryPending.current = true;
        setProfileRetrying(true);
        void withReadTimeout(refreshProfile()).then(() => setProfileError(false)).catch(() => setProfileError(true)).finally(() => { retryPending.current = false; setProfileRetrying(false); });
      }} />
      <PrimaryButton title="Sign out" disabled={profileRetrying} onPress={() => { void signOut().catch(() => setProfileError(true)); }} />
      <GlassToastPopup />
    </View>;
  }

  return (
    <View style={styles.root}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <OfflineIndicatorBanner />
      <Slot />
      <AppTourOverlay />
      <GlassToastPopup />
    </View>
  );
}

function AccountFitnessProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return <FitnessProvider key={user?.uid ?? 'signed-out'}>{children}</FitnessProvider>;
}

function AccountModeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return <ModeProvider key={user?.uid ?? 'signed-out'}>{children}</ModeProvider>;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <AccountModeProvider>
              <AccountFitnessProvider>
                <RootNavigator />
              </AccountFitnessProvider>
            </AccountModeProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

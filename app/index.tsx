import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '../src/state/AuthContext';
import { useAppMode } from '../src/state/ModeContext';
import { useTheme } from '../src/theme/ThemeContext';
import { DumbbellLoadingIndicator } from '../src/components/DumbbellLoadingIndicator';

export default function IndexGate() {
  const { user, profile, isLoading, hasCompletedWelcome, needsPasswordSetup } = useAuth();
  const { appMode } = useAppMode();
  const { colors } = useTheme();

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <DumbbellLoadingIndicator size={36} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href={hasCompletedWelcome ? '/(auth)/login' : '/(auth)/welcome'} />;
  }

  if (needsPasswordSetup) {
    return <Redirect href="/(auth)/set-password" />;
  }

  if (profile && !profile.isOnboarded) {
    return <Redirect href="/(onboarding)/setup" />;
  }

  return <Redirect href={appMode === 'DISCOVER' ? '/(tabs)/home' : '/(tabs)/tracker'} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

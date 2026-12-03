import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../state/AuthContext';
import { Palette } from '../theme/colors';
import { GlassCard } from './GlassCard';
import { PrimaryButton } from './PrimaryButton';

/**
 * Biometric + password fallback App Lock screen (mirrors AppLockScreen.kt).
 */
export function AppLockScreen() {
  const { colors, isDark } = useTheme();
  const { unlockWithBiometrics, unlockWithPassword, signOut } = useAuth();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPasswordFallback, setShowPasswordFallback] = useState(false);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const [pulse] = useState(() => new Animated.Value(1));
  const autoPrompted = useRef(false);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.08,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();

    if (!autoPrompted.current) {
      autoPrompted.current = true;
      unlockWithBiometrics().then((ok) => {
        if (!ok) {
          setErrorMessage('Face ID / Touch ID not completed. Tap to retry or use password.');
        }
      }).catch(() => setErrorMessage('Biometric authentication is unavailable. Try again or use password.'));
    }

    return () => loop.stop();
  }, [pulse, unlockWithBiometrics]);

  const handleBiometricRetry = async () => {
    setErrorMessage(null);
    try {
      const ok = await unlockWithBiometrics();
      if (!ok) setErrorMessage('Biometric authentication failed. Try again or enter your password.');
    } catch {
      setErrorMessage('Biometric authentication is unavailable. Try again or use password.');
    }
  };

  const handlePasswordUnlock = async () => {
    if (!password) {
      setErrorMessage('Enter your password to unlock.');
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      await unlockWithPassword(password);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Incorrect password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.container}>
        <Image
          source={
            isDark
              ? require('../../assets/images/beyounge_logo_dark.png')
              : require('../../assets/images/beyounge_logo_light.png')
          }
          style={styles.logo}
          resizeMode="contain"
        />

        <Animated.View style={{ transform: [{ scale: pulse }] }}>
          <Pressable
            onPress={handleBiometricRetry}
            style={[
              styles.ring,
              {
                backgroundColor: colors.primaryContainer,
                borderColor: Palette.primary,
              },
            ]}
          >
            <Ionicons name="finger-print" size={44} color={Palette.secondary} />
          </Pressable>
        </Animated.View>

        <Text style={[styles.title, { color: colors.text }]}>Beyounge Locked</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Verify with Face ID, Touch ID, or your account password.
        </Text>

        {errorMessage && (
          <Text style={styles.errorText}>{errorMessage}</Text>
        )}

        {showPasswordFallback ? (
          <GlassCard style={styles.card}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Account password"
              placeholderTextColor={colors.textTertiary}
              secureTextEntry
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
              ]}
            />
            <PrimaryButton
              title="Unlock with Password"
              onPress={handlePasswordUnlock}
              loading={loading}
              style={styles.btn}
            />
            <Pressable
              onPress={() => setShowPasswordFallback(false)}
              style={styles.linkBtn}
            >
              <Text style={[styles.linkText, { color: Palette.secondary }]}>
                Use Face ID / Touch ID instead
              </Text>
            </Pressable>
          </GlassCard>
        ) : (
          <View style={styles.actions}>
            <PrimaryButton title="Unlock with Biometrics" onPress={handleBiometricRetry} />
            <Pressable
              onPress={() => setShowPasswordFallback(true)}
              style={styles.linkBtn}
            >
              <Text style={[styles.linkText, { color: Palette.secondary }]}>
                Use account password
              </Text>
            </Pressable>
          </View>
        )}

        <Pressable
          onPress={() => {
            signOut().catch(() => {});
          }}
          style={styles.signOutBtn}
        >
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
  logo: { width: 140, height: 36, marginBottom: 8 },
  ring: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 14, textAlign: 'center', maxWidth: 280 },
  errorText: { color: '#FF3B30', fontSize: 13, textAlign: 'center' },
  card: { width: '100%', maxWidth: 340, padding: 18 },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
    marginBottom: 12,
  },
  actions: { width: '100%', maxWidth: 280, marginTop: 6 },
  btn: { marginTop: 2 },
  linkBtn: { alignSelf: 'center', marginTop: 14 },
  linkText: { fontSize: 13, fontWeight: '700' },
  signOutBtn: { marginTop: 18 },
  signOutText: { color: '#FF3B30', fontSize: 13, fontWeight: '600' },
});

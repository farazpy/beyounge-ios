import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { AppConfig } from '../../src/config/appConfig';
import { Palette } from '../../src/theme/colors';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';

WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const { colors, isDark } = useTheme();
  const {
    signIn,
    signInWithGoogleIdToken,
    signInWithAppleToken,
    isFirebaseReady,
    isUsingMySqlBackend,
  } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const authPending = useRef(false);
  const [appleAvailable, setAppleAvailable] = useState(false);

  const [googleRequest, googleResponse, promptGoogleAsync] = Google.useIdTokenAuthRequest({
    webClientId: AppConfig.googleWebClientId,
    iosClientId: AppConfig.googleIosClientId || AppConfig.googleWebClientId,
    androidClientId: AppConfig.googleWebClientId,
  });
  const handledGoogleResponse = useRef<typeof googleResponse | null>(null);

  useEffect(() => {
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync()
        .then(setAppleAvailable)
        .catch(() => setAppleAvailable(false));
    }
  }, []);

  useEffect(() => {
    if (!googleResponse || handledGoogleResponse.current === googleResponse) return;
    handledGoogleResponse.current = googleResponse;
    if (googleResponse?.type === 'success') {
      const idToken = googleResponse.params?.id_token;
      if (idToken) {
        void Promise.resolve().then(async () => {
          setLoading(true);
          try { await signInWithGoogleIdToken(idToken); }
          catch (err) { showToast(err instanceof Error ? err.message : 'Google sign-in failed', 'error', true); }
          finally { setLoading(false); }
        });
      } else {
        showToast('Google sign-in did not return an identity token. Please try again.', 'error');
      }
    } else if (googleResponse?.type === 'error') {
      showToast('Google sign-in failed. Please try again.', 'error');
    }
  }, [googleResponse, signInWithGoogleIdToken, showToast]);

  const handleLogin = async () => {
    if (authPending.current || loading) return;
    if (!email.trim() || !password) {
      setLoginError('Enter your email or username and password to sign in.');
      return;
    }
    setLoginError('');
    authPending.current = true;
    setLoading(true);
    try {
      await signIn(email, password);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const message = code === 'auth/invalid-email' ? 'Enter a valid email address or username.'
        : code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found' ? 'Incorrect email, username, or password.'
        : code === 'auth/too-many-requests' ? 'Too many attempts. Please try again later or reset your password.'
        : code === 'auth/network-request-failed' ? 'Could not connect. Check your internet connection and try again.'
        : err instanceof Error ? err.message : 'Sign in failed. Please try again.';
      setLoginError(message);
    } finally {
      authPending.current = false;
      setLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    if (authPending.current || loading) return;
    authPending.current = true;
    setLoading(true);
    try {
      const rawNonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
      const hashedNonce = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        rawNonce
      );
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
        nonce: hashedNonce,
      });
      if (!credential.identityToken) {
        showToast('Apple sign-in did not return an identity token.', 'error');
        return;
      }
      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
        .filter(Boolean)
        .join(' ');
      await signInWithAppleToken(credential.identityToken, rawNonce, fullName);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'ERR_REQUEST_CANCELED') {
        showToast(err instanceof Error ? err.message : 'Apple sign-in failed.', 'error');
      }
    } finally {
      authPending.current = false;
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      {isDark && (
        <LinearGradient
          colors={['rgba(99, 102, 241, 0.22)', 'rgba(139, 92, 246, 0.06)', 'transparent']}
          style={styles.topGlow}
        />
      )}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brandBlock}>
            <Image
              source={
                isDark
                  ? require('../../assets/images/beyounge_logo_dark.png')
                  : require('../../assets/images/beyounge_logo_light.png')
              }
              style={styles.brandLogo}
              resizeMode="contain"
            />
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Sign in to sync your workouts, diet, and coach.
            </Text>
          </View>

          {!isFirebaseReady && (
            <GlassCard style={styles.noticeCard}>
              <View style={styles.noticeRow}>
                <Ionicons name="warning" size={20} color="#F59E0B" />
                <Text style={[styles.noticeText, { color: colors.textSecondary }]}>
                  Add <Text style={styles.bold}>EXPO_PUBLIC_FIREBASE_API_KEY</Text> and{' '}
                  <Text style={styles.bold}>EXPO_PUBLIC_FIREBASE_APP_ID</Text> to{' '}
                  <Text style={styles.bold}>.env</Text> to enable live sign-in.
                </Text>
              </View>
            </GlassCard>
          )}

          {isFirebaseReady && !isUsingMySqlBackend && (
            <GlassCard style={styles.noticeCard}>
              <View style={styles.noticeRow}>
                <Ionicons name="warning" size={20} color="#F59E0B" />
                <Text style={[styles.noticeText, { color: colors.textSecondary }]}>
                  <Text style={styles.bold}>EXPO_PUBLIC_BACKEND_API_URL</Text> is missing in{' '}
                  <Text style={styles.bold}>.env</Text>. Set it to connect to your MySQL backend.
                </Text>
              </View>
            </GlassCard>
          )}

          <GlassCard style={styles.formCard}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Email or username</Text>
            <TextInput
              value={email}
              onChangeText={(value) => { setEmail(value); if (loginError) setLoginError(''); }}
              placeholder="Email or username"
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="username"
              keyboardType="email-address"
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.fill,
                  borderColor: colors.border,
                },
              ]}
            />

            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 14 }]}>
              Password
            </Text>
            <View
              style={[
                styles.passwordRow,
                {
                  backgroundColor: colors.fill,
                  borderColor: colors.border,
                },
              ]}
            >
              <TextInput
                value={password}
                onChangeText={(value) => { setPassword(value); if (loginError) setLoginError(''); }}
                placeholder="Enter password"
                placeholderTextColor={colors.textTertiary}
                secureTextEntry={!showPassword}
                style={[styles.passwordInput, { color: colors.text }]}
              />
              <Pressable onPress={() => setShowPassword((prev) => !prev)} hitSlop={8}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={colors.textSecondary}
                />
              </Pressable>
            </View>

            {loginError ? <Text accessibilityLiveRegion="polite" style={{ color: '#DC3545', fontSize: 13, lineHeight: 19, marginTop: 12 }}>{loginError}</Text> : null}

            <Link href="/(auth)/forgot-password" asChild>
              <Pressable style={styles.forgotBtn}>
                <Text style={[styles.forgotText, { color: Palette.secondary }]}>
                  Forgot password?
                </Text>
              </Pressable>
            </Link>

            <PrimaryButton
              title="Sign In"
              onPress={handleLogin}
              loading={loading}
              style={styles.submitBtn}
            />

            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              <Text style={[styles.dividerText, { color: colors.textTertiary }]}>or</Text>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            </View>

            <Pressable
              onPress={() => {
                promptGoogleAsync().catch(() => showToast('Could not open Google sign-in. Please try again.', 'error'));
              }}
              disabled={!googleRequest || loading}
              style={[
                styles.socialBtn,
                { backgroundColor: colors.fill, borderColor: colors.border },
              ]}
            >
              <Ionicons name="logo-google" size={18} color={colors.text} />
              <Text style={[styles.socialBtnText, { color: colors.text }]}>
                Continue with Google
              </Text>
            </Pressable>

            {appleAvailable && (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={
                  isDark
                    ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                    : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                }
                cornerRadius={14}
                style={styles.appleBtn}
                onPress={handleAppleSignIn}
              />
            )}
          </GlassCard>

          <View style={styles.footerRow}>
            <Text style={{ color: colors.textSecondary }}>New to Beyounge? </Text>
            <Link href="/(auth)/register" asChild>
              <Pressable>
                <Text style={{ color: Palette.secondary, fontWeight: '700' }}>
                  Create account
                </Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 260 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 16,
  },
  brandBlock: { alignItems: 'center', marginBottom: 4 },
  brandLogo: { width: 190, height: 54, marginBottom: 8 },
  subtitle: { fontSize: 14, textAlign: 'center', maxWidth: 280 },
  noticeCard: { paddingVertical: 12 },
  noticeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 18 },
  bold: { fontWeight: '700' },
  formCard: { padding: 20 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  passwordRow: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: { flex: 1, fontSize: 15 },
  forgotBtn: { alignSelf: 'flex-end', marginTop: 10, marginBottom: 16 },
  forgotText: { fontSize: 13, fontWeight: '600' },
  submitBtn: { marginTop: 4 },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 16,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12, fontWeight: '600' },
  socialBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  socialBtnText: { fontSize: 15, fontWeight: '600' },
  appleBtn: { width: '100%', height: 48, marginTop: 10 },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 4 },
});

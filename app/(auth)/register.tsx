import React, { useRef, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';

export default function RegisterScreen() {
  const { colors } = useTheme();
  const { signUp } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);

  const handleRegister = async () => {
    if (pending.current) return;
    if (!displayName.trim() || !email.trim() || password.length < 6) {
      showToast('Enter your name, valid email, and password (6+ chars).', 'error');
      return;
    }
    if (password !== confirmPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }
    pending.current = true;
    setLoading(true);
    try {
      await signUp(email, password, displayName);
      showToast('Account created!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign up failed.', 'error', true);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
            <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
          </Pressable>

          <Image
            source={require('../../assets/images/register_illustration.png')}
            style={styles.hero}
            resizeMode="cover"
          />

          <Text style={[styles.title, { color: colors.text }]}>Create Account</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Join Beyounge and sync across iOS & Android.
          </Text>

          <GlassCard style={styles.card}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Full Name</Text>
            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Alex Morgan"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
              ]}
            />

            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 12 }]}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
              ]}
            />

            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 12 }]}>
              Password
            </Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="At least 6 characters"
              placeholderTextColor={colors.textTertiary}
              secureTextEntry
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
              ]}
            />

            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 12 }]}>
              Confirm Password
            </Text>
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Re-enter password"
              placeholderTextColor={colors.textTertiary}
              secureTextEntry
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
              ]}
            />

            <PrimaryButton
              title="Create Account"
              onPress={handleRegister}
              loading={loading}
              style={styles.submitBtn}
            />
          </GlassCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, padding: 20, paddingBottom: 32 },
  backBtn: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, alignSelf: 'flex-start' },
  backText: { fontSize: 16, fontWeight: '600' },
  hero: { width: '100%', height: 150, borderRadius: 20, marginBottom: 16 },
  title: { fontSize: 28, fontWeight: '800' },
  subtitle: { fontSize: 14, marginTop: 4, marginBottom: 16 },
  card: { padding: 18 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  submitBtn: { marginTop: 20 },
});

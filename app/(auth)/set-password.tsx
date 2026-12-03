import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { Palette } from '../../src/theme/colors';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';

/**
 * Password setup screen for Google/Apple sign-in users (mirrors SetPasswordScreen.kt).
 */
export default function SetPasswordScreen() {
  const { colors } = useTheme();
  const { setAccountPassword } = useAuth();
  const { showToast } = useToast();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (password.length < 6) {
      showToast('Password must be at least 6 characters.', 'error');
      return;
    }
    if (password !== confirmPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }
    setLoading(true);
    try {
      await setAccountPassword(password);
      showToast('Password secured for your account.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save password.', 'error', true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.iconWrap}>
            <View
              style={[
                styles.iconOuter,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
              ]}
            >
              <View style={[styles.iconInner, { backgroundColor: colors.primaryContainer }]}>
                <Ionicons name="key" size={30} color={Palette.secondary} />
              </View>
            </View>
          </View>

          <Text style={[styles.title, { color: colors.text }]}>Set Account Password</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Create a password so you can also sign in with email or unlock App Lock anytime.
          </Text>

          <GlassCard style={styles.card}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>New Password</Text>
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

            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 14 }]}>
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
              title="Save Password & Continue"
              onPress={handleSave}
              loading={loading}
              style={styles.btn}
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
  content: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  iconWrap: { alignItems: 'center', marginBottom: 16 },
  iconOuter: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    lineHeight: 20,
  },
  card: { padding: 18 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  btn: { marginTop: 20 },
});

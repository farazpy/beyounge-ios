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
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pedometer } from 'expo-sensors';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { LiveApi } from '../../src/services/apiClient';
import { Palette, SemanticMetrics } from '../../src/theme/colors';
import { getEffectiveAvatar } from '../../src/types/models';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { withReadTimeout } from '../../src/utils/withReadTimeout';

const GENDERS = ['Male', 'Female', 'Other'] as const;
const GOALS = [
  { id: 'Build Muscle', icon: 'barbell', subtitle: 'Hypertrophy & strength progression' },
  { id: 'Lose Fat', icon: 'flame', subtitle: 'Calorie deficit & metabolic conditioning' },
  { id: 'Stay Consistent', icon: 'pulse', subtitle: 'Balanced habits, steps & recovery' },
  { id: 'Athletic Performance', icon: 'trophy', subtitle: 'Speed, stamina & functional power' },
] as const;

const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];

function computeAge(dobStr: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return 0;
  const parts = dobStr.split('-');
  if (parts.length !== 3) return 0;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d) return 0;
  const birthday = new Date(y, m - 1, d);
  if (birthday.getFullYear() !== y || birthday.getMonth() !== m - 1 || birthday.getDate() !== d) return 0;
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) {
    age--;
  }
  return age;
}

/**
 * 4-step Beyounge Onboarding Wizard (mirrors OnboardingScreen.kt + OnboardingViewModel.kt).
 */
export default function OnboardingSetupScreen() {
  const { colors } = useTheme();
  const { profile, user, updateUserProfile } = useAuth();
  const { showToast } = useToast();

  const totalSteps = 4;
  const [step, setStep] = useState(1);
  const [healthOptIn, setHealthOptIn] = useState(false);
  const [healthPending, setHealthPending] = useState(false);
  const permissionPending = useRef(false);

  const requestStepPermission = async () => {
    if (permissionPending.current || healthOptIn) return;
    permissionPending.current = true;
    setHealthPending(true);
    try {
      if (!await Pedometer.isAvailableAsync()) {
        showToast('Step tracking is unavailable on this device.', 'info');
        return;
      }
      const permission = await Pedometer.requestPermissionsAsync();
      setHealthOptIn(permission.granted);
      showToast(permission.granted ? 'Motion access enabled for step tracking.' : 'Motion access was not granted. You can change it in iPhone Settings.', permission.granted ? 'success' : 'info');
    } catch {
      showToast('Could not request motion access. Try again later.', 'error');
    } finally {
      permissionPending.current = false;
      setHealthPending(false);
    }
  };

  const defaultUsername = (profile?.username || user?.email?.split('@')[0] || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 16);

  const [displayName, setDisplayName] = useState(
    profile?.displayName || user?.displayName || ''
  );
  const [username, setUsername] = useState(defaultUsername);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);

  const [phoneNumber, setPhoneNumber] = useState(profile?.phoneNumber || '');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [checkingPhone, setCheckingPhone] = useState(false);

  const [dob, setDob] = useState(profile?.dob || '2000-01-01');
  const [gender, setGender] = useState(profile?.gender || 'Male');
  const [height, setHeight] = useState(profile?.height ? String(profile.height) : '172');
  const [weight, setWeight] = useState(profile?.weight ? String(profile.weight) : '70');
  const [fitnessGoal, setFitnessGoal] = useState(profile?.fitnessGoal || 'Build Muscle');
  const [saving, setSaving] = useState(false);
  const [usernameAttempt, setUsernameAttempt] = useState(0);
  const [phoneAttempt, setPhoneAttempt] = useState(0);
  const savePending = useRef(false);

  const usernameTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phoneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clean = username.trim().toLowerCase();
    let active = true;
    if (usernameTimer.current) clearTimeout(usernameTimer.current);
    if (!clean) {
      setCheckingUsername(false);
      setUsernameError('Username is required.');
      return;
    }
    if (clean.length < 5 || clean.length > 16) {
      setCheckingUsername(false);
      setUsernameError('Username must be between 5 and 16 characters.');
      return;
    }
    if (!/^[a-z0-9_]+$/.test(clean)) {
      setCheckingUsername(false);
      setUsernameError('Only lowercase letters, numbers, and underscores.');
      return;
    }
    setUsernameError(null);
    setCheckingUsername(true);
    usernameTimer.current = setTimeout(async () => {
      try {
        const res = await withReadTimeout(LiveApi.checkUsernameAvailable(clean));
        if (active) setUsernameError(res.available ? null : 'Username is already taken.');
      } catch {
        if (active) setUsernameError('Could not check username availability. Try again.');
      } finally {
        if (active) setCheckingUsername(false);
      }
    }, 450);

    return () => {
      active = false;
      if (usernameTimer.current) clearTimeout(usernameTimer.current);
    };
  }, [username, usernameAttempt]);

  useEffect(() => {
    const digits = phoneNumber.replace(/\D/g, '');
    let active = true;
    if (phoneTimer.current) clearTimeout(phoneTimer.current);
    if (!digits) {
      setCheckingPhone(false);
      setPhoneError(null);
      return;
    }
    if (digits.length !== 10) {
      setCheckingPhone(false);
      setPhoneError('Mobile number must be exactly 10 digits.');
      return;
    }
    setPhoneError(null);
    setCheckingPhone(true);
    phoneTimer.current = setTimeout(async () => {
      try {
        const res = await withReadTimeout(LiveApi.checkPhoneAvailable(digits));
        if (active) setPhoneError(res.available ? null : 'Mobile number is already registered.');
      } catch {
        if (active) setPhoneError('Could not check mobile number availability. Try again.');
      } finally {
        if (active) setCheckingPhone(false);
      }
    }, 450);

    return () => {
      active = false;
      if (phoneTimer.current) clearTimeout(phoneTimer.current);
    };
  }, [phoneNumber, phoneAttempt]);

  const handleContinue = async () => {
    if (step === 1) {
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!displayName.trim()) {
        showToast('Full Name is required.', 'error');
        return;
      }
      if (checkingUsername || checkingPhone) {
        showToast('Checking availability...', 'info');
        return;
      }
      if (usernameError) {
        if (usernameError.startsWith('Could not check')) {
          setUsernameAttempt((value) => value + 1);
          showToast('Checking username again…', 'info');
          return;
        }
        showToast(usernameError, 'error');
        return;
      }
      const digits = phoneNumber.replace(/\D/g, '');
      if (digits.length !== 10) {
        showToast('Mobile number must be exactly 10 digits.', 'error');
        return;
      }
      if (phoneError) {
        if (phoneError.startsWith('Could not check')) {
          setPhoneAttempt((value) => value + 1);
          showToast('Checking mobile number again…', 'info');
          return;
        }
        showToast(phoneError, 'error');
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      const age = computeAge(dob.trim());
      if (age < 13 || age > 110) {
        showToast('You must be at least 13 years old (YYYY-MM-DD).', 'error');
        return;
      }
      setStep(4);
      return;
    }

    const h = Number(height);
    const w = Number(weight);
    if (!h || h < 50 || h > 250) {
      showToast('Enter a valid height (50 - 250 cm).', 'error');
      return;
    }
    if (!w || w < 20 || w > 300) {
      showToast('Enter a valid weight (20 - 300 kg).', 'error');
      return;
    }

    // Calculate smart daily targets based on weight & goal
    const baseCalories = Math.round(w * 30);
    const dailyCaloriesTarget =
      fitnessGoal === 'Lose Fat'
        ? Math.max(1400, baseCalories - 400)
        : fitnessGoal === 'Build Muscle'
        ? baseCalories + 300
        : baseCalories;
    const dailyProteinTarget = Math.max(80, Math.round(w * 2.0));
    const dailyWaterTarget = Math.max(2000, Math.round(w * 35));

    if (savePending.current) return;
    savePending.current = true;
    setSaving(true);
    try {
      await updateUserProfile({
        displayName: displayName.trim(),
        username: username.trim().toLowerCase(),
        phoneNumber: phoneNumber.replace(/\D/g, '').slice(0, 10),
        dob: dob.trim(),
        gender,
        height: h,
        weight: w,
        fitnessGoal,
        dailyCaloriesTarget,
        dailyProteinTarget,
        dailyWaterTarget,
        dailyStepsTarget: 10000,
        isOnboarded: true,
      });
      await AsyncStorage.setItem('beyounge_is_newly_onboarded', 'true').catch(() => {});
      showToast('Profile ready! Welcome to Beyounge.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error', true);
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  };

  const avatarUri = getEffectiveAvatar({ photoUrl: profile?.photoUrl, gender });
  const dobParts = dob.split('-');
  const birthYear = dobParts[0] || '2000';
  const birthMonth = dobParts[1] || '01';
  const birthDay = dobParts[2] || '01';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <View style={styles.header}>
          <View
            style={[
              styles.brandBadge,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Image
              source={require('../../assets/images/logo_icon.png')}
              style={styles.brandIcon}
            />
            <Text style={[styles.brandText, { color: Palette.primary }]}>BEYOUNGE FITNESS</Text>
          </View>
          <View
            style={[
              styles.stepPill,
              { backgroundColor: colors.primaryContainer, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.stepPillText, { color: Palette.secondary }]}>
              STEP {step} OF {totalSteps}
            </Text>
          </View>
        </View>

        <View style={styles.progressTrack}>
          {[1, 2, 3, 4].map((s) => (
            <View
              key={s}
              style={[
                styles.progressBar,
                {
                  backgroundColor:
                    s === step
                      ? Palette.primary
                      : s < step
                      ? SemanticMetrics.steps
                      : colors.border,
                },
              ]}
            />
          ))}
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <GlassCard style={styles.card}>
            {step === 1 && (
              <View style={styles.stepContent}>
                <View style={[styles.stepIconWrap, { backgroundColor: colors.primaryContainer }]}>
                  <Ionicons name="heart" size={34} color={Palette.secondary} />
                </View>
                <Text style={[styles.stepTitle, { color: colors.text }]}>
                  Track Your Steps
                </Text>
                <Text style={[styles.stepSub, { color: colors.textSecondary }]}>
                  Allow motion access to track steps on this iPhone. Apple Health and workout synchronization are not available yet.
                </Text>

                <Pressable
                  onPress={() => { void requestStepPermission(); }}
                  disabled={healthPending || healthOptIn}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: healthPending || healthOptIn, busy: healthPending }}
                  style={[
                    styles.healthToggle,
                    {
                      backgroundColor: healthOptIn ? colors.primaryContainer : colors.fill,
                      borderColor: healthOptIn ? Palette.primary : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={healthOptIn ? 'checkmark-circle' : 'fitness-outline'}
                    size={22}
                    color={healthOptIn ? SemanticMetrics.steps : Palette.secondary}
                  />
                  <Text style={[styles.healthToggleText, { color: colors.text }]}>
                    {healthPending ? 'Requesting Motion Access…' : healthOptIn ? 'Motion Access Enabled' : 'Enable Step Tracking'}
                  </Text>
                </Pressable>
              </View>
            )}

            {step === 2 && (
              <View style={styles.stepContent}>
                <Image source={{ uri: avatarUri }} style={styles.avatarPreview} />
                <Text style={[styles.stepTitle, { color: colors.text }]}>Athlete Identity</Text>
                <Text style={[styles.stepSub, { color: colors.textSecondary }]}>
                  Claim your unique handle and athlete display profile.
                </Text>

                <FieldLabel text="Full Name" color={colors.textSecondary} />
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

                <FieldLabel text="Username (5–16 chars)" color={colors.textSecondary} />
                <TextInput
                  value={username}
                  onChangeText={(t) =>
                    setUsername(
                      t
                        .toLowerCase()
                        .replace(/ /g, '_')
                        .replace(/[^a-z0-9_]/g, '')
                        .slice(0, 16)
                    )
                  }
                  autoCapitalize="none"
                  placeholder="alex_fit"
                  placeholderTextColor={colors.textTertiary}
                  style={[
                    styles.input,
                    { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                  ]}
                />
                {checkingUsername ? (
                  <Text style={[styles.helper, { color: colors.textSecondary }]}>
                    Checking availability...
                  </Text>
                ) : usernameError ? (
                  <Text style={styles.errorText}>{usernameError}</Text>
                ) : (
                  <Text style={[styles.helper, { color: SemanticMetrics.steps }]}>
                    @{username} is available
                  </Text>
                )}

                <FieldLabel text="Mobile Number (10 digits)" color={colors.textSecondary} />
                <TextInput
                  value={phoneNumber}
                  onChangeText={(t) => setPhoneNumber(t.replace(/\D/g, '').slice(0, 10))}
                  keyboardType="phone-pad"
                  placeholder="9876543210"
                  placeholderTextColor={colors.textTertiary}
                  style={[
                    styles.input,
                    { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                  ]}
                />
                {checkingPhone ? (
                  <Text style={[styles.helper, { color: colors.textSecondary }]}>
                    Verifying number...
                  </Text>
                ) : (
                  phoneError && <Text style={styles.errorText}>{phoneError}</Text>
                )}
              </View>
            )}

            {step === 3 && (
              <View style={styles.stepContent}>
                <Text style={[styles.stepTitle, { color: colors.text }]}>Biometrics & Age</Text>
                <Text style={[styles.stepSub, { color: colors.textSecondary }]}>
                  Used for accurate calorie, protein, and recovery targets.
                </Text>

                <FieldLabel text="Gender" color={colors.textSecondary} />
                <View style={styles.chipRow}>
                  {GENDERS.map((g) => {
                    const active = gender === g;
                    return (
                      <Pressable
                        key={g}
                        onPress={() => setGender(g)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? Palette.primary : colors.fill,
                            borderColor: active ? Palette.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{ color: active ? '#FFFFFF' : colors.text, fontWeight: '700' }}
                        >
                          {g}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <FieldLabel text="Date of Birth (Year / Month / Day)" color={colors.textSecondary} />
                <View style={styles.threeCol}>
                  <TextInput
                    value={birthYear}
                    onChangeText={(y) =>
                      setDob(`${y.replace(/\D/g, '').slice(0, 4)}-${birthMonth}-${birthDay}`)
                    }
                    keyboardType="numeric"
                    placeholder="YYYY"
                    maxLength={4}
                    style={[
                      styles.input,
                      styles.col,
                      { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                    ]}
                  />
                  <TextInput
                    value={birthMonth}
                    onChangeText={(m) => {
                      const clean = m.replace(/\D/g, '').slice(0, 2);
                      setDob(`${birthYear}-${clean}-${birthDay}`);
                    }}
                    keyboardType="numeric"
                    placeholder="MM"
                    maxLength={2}
                    style={[
                      styles.input,
                      styles.col,
                      { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                    ]}
                  />
                  <TextInput
                    value={birthDay}
                    onChangeText={(d) => {
                      const clean = d.replace(/\D/g, '').slice(0, 2);
                      setDob(`${birthYear}-${birthMonth}-${clean}`);
                    }}
                    keyboardType="numeric"
                    placeholder="DD"
                    maxLength={2}
                    style={[
                      styles.input,
                      styles.col,
                      { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                    ]}
                  />
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.monthStrip}
                >
                  {MONTHS.map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => setDob(`${birthYear}-${m}-${birthDay}`)}
                      style={[
                        styles.monthPill,
                        {
                          backgroundColor: birthMonth === m ? Palette.primary : colors.fill,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: birthMonth === m ? '#FFFFFF' : colors.textSecondary,
                          fontSize: 12,
                          fontWeight: '700',
                        }}
                      >
                        M{m}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <Text style={[styles.helper, { color: colors.textSecondary }]}>
                  Age detected: {computeAge(dob)} years (minimum 13)
                </Text>
              </View>
            )}

            {step === 4 && (
              <View style={styles.stepContent}>
                <Text style={[styles.stepTitle, { color: colors.text }]}>Body & Goals</Text>
                <Text style={[styles.stepSub, { color: colors.textSecondary }]}>
                  Tailor your FitMe nutrition and training targets.
                </Text>

                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <FieldLabel text="Height (cm)" color={colors.textSecondary} />
                    <TextInput
                      value={height}
                      onChangeText={setHeight}
                      keyboardType="numeric"
                      style={[
                        styles.input,
                        {
                          color: colors.text,
                          backgroundColor: colors.fill,
                          borderColor: colors.border,
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.col}>
                    <FieldLabel text="Weight (kg)" color={colors.textSecondary} />
                    <TextInput
                      value={weight}
                      onChangeText={setWeight}
                      keyboardType="numeric"
                      style={[
                        styles.input,
                        {
                          color: colors.text,
                          backgroundColor: colors.fill,
                          borderColor: colors.border,
                        },
                      ]}
                    />
                  </View>
                </View>

                <FieldLabel text="Select Your Primary Goal" color={colors.textSecondary} />
                <View style={styles.goalList}>
                  {GOALS.map((g) => {
                    const active = fitnessGoal === g.id;
                    return (
                      <Pressable
                        key={g.id}
                        onPress={() => setFitnessGoal(g.id)}
                        style={[
                          styles.goalRow,
                          {
                            backgroundColor: active ? colors.primaryContainer : colors.fill,
                            borderColor: active ? Palette.primary : colors.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name={g.icon}
                          size={20}
                          color={active ? Palette.secondary : colors.textSecondary}
                        />
                        <View style={styles.flex}>
                          <Text style={[styles.goalTitle, { color: colors.text }]}>{g.id}</Text>
                          <Text style={[styles.goalSub, { color: colors.textSecondary }]}>
                            {g.subtitle}
                          </Text>
                        </View>
                        {active && (
                          <Ionicons name="checkmark-circle" size={20} color={Palette.secondary} />
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </GlassCard>
        </ScrollView>

        <View style={styles.footer}>
          {step > 1 && (
            <Pressable
              onPress={() => setStep((prev) => Math.max(1, prev - 1))}
              style={[
                styles.backBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="arrow-back" size={18} color={colors.text} />
              <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
            </Pressable>
          )}
          <PrimaryButton
            title={step === totalSteps ? 'Complete & Enter' : 'Continue'}
            onPress={() => {
              handleContinue().catch(() => {});
            }}
            loading={saving}
            style={styles.continueBtn}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function FieldLabel({ text, color }: { text: string; color: string }) {
  return <Text style={[styles.label, { color }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  brandIcon: { width: 18, height: 18, borderRadius: 4 },
  brandText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  stepPillText: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 },
  progressTrack: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  progressBar: { flex: 1, height: 5, borderRadius: 3 },
  scroll: { paddingHorizontal: 20, paddingBottom: 16 },
  card: { padding: 20 },
  stepContent: { gap: 4 },
  stepIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 10,
  },
  avatarPreview: {
    width: 74,
    height: 74,
    borderRadius: 37,
    alignSelf: 'center',
    marginBottom: 8,
  },
  stepTitle: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  stepSub: { fontSize: 13, textAlign: 'center', lineHeight: 19, marginBottom: 10 },
  healthToggle: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  healthToggleText: { flex: 1, fontSize: 14, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600', marginTop: 12, marginBottom: 6 },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  helper: { fontSize: 12, marginTop: 4, fontWeight: '600' },
  errorText: { fontSize: 12, marginTop: 4, color: '#FF3B30', fontWeight: '600' },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  threeCol: { flexDirection: 'row', gap: 8 },
  col: { flex: 1 },
  monthStrip: { marginTop: 10, marginBottom: 4 },
  monthPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    marginRight: 6,
  },
  goalList: { gap: 8, marginTop: 4 },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  goalTitle: { fontSize: 14, fontWeight: '700' },
  goalSub: { fontSize: 12, marginTop: 1 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 52,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1,
  },
  backText: { fontSize: 14, fontWeight: '700' },
  continueBtn: { flex: 1 },
});

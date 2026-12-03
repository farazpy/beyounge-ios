import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/theme/ThemeContext';
import { useAuth } from '../src/state/AuthContext';
import { useToast } from '../src/state/ToastContext';
import { LiveApi } from '../src/services/apiClient';
import { pickAndUploadImage } from '../src/services/mediaUpload';
import { Palette } from '../src/theme/colors';
import { GlassCard } from '../src/components/GlassCard';
import { PrimaryButton } from '../src/components/PrimaryButton';

export default function CoachRegisterScreen() {
  const { profile } = useAuth();
  return <CoachRegisterContent key={profile?.uid || 'signed-out'} />;
}

function CoachRegisterContent() {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [fullName, setFullName] = useState(profile?.displayName || '');
  const [phoneNumber, setPhoneNumber] = useState(profile?.phoneNumber || '');
  const [cityLocation, setCityLocation] = useState('');
  const [specialization, setSpecialization] = useState('Hypertrophy & Nutrition');
  const [experienceYears, setExperienceYears] = useState('3');
  const [certificationName, setCertificationName] = useState('NASM / ACE');
  const [certificationUrl, setCertificationUrl] = useState('');
  const [monthlyFee, setMonthlyFee] = useState('1499');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const submissionPending = useRef(false);
  const uploadPending = useRef(false);

  const handleUploadCert = async () => {
    if (uploadPending.current || submissionPending.current) return;
    uploadPending.current = true;
    setUploading(true);
    try {
      const url = await pickAndUploadImage({ folder: 'coach-certs', aspect: [4, 3] });
      if (url) {
        setCertificationUrl(url);
        showToast('Certificate uploaded.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      uploadPending.current = false;
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (submissionPending.current || uploadPending.current) return;
    if (!fullName.trim() || !specialization.trim() || !cityLocation.trim()) {
      showToast('Full name, city, and specialization are required.', 'error');
      return;
    }
    submissionPending.current = true;
    setSaving(true);
    try {
      await LiveApi.applyAsCoach({
        fullName: fullName.trim(),
        email: profile?.email || '',
        phoneNumber: phoneNumber.trim(),
        cityLocation: cityLocation.trim(),
        specialization: specialization.trim(),
        experienceYears: experienceYears.trim(),
        certificationName: certificationName.trim(),
        certificationUrl,
        monthlyFee: monthlyFee.trim(),
        experience: bio.trim(),
      });
      showToast('Coach application submitted for verification!', 'success');
      router.back();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Application failed', 'error');
    } finally {
      submissionPending.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.text }]}>Apply as Beyounge Coach</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <GlassCard style={styles.card}>
          <Field label="Full Name" value={fullName} onChangeText={setFullName} />
          <Field label="Phone Number" value={phoneNumber} onChangeText={setPhoneNumber} keyboardType="phone-pad" />
          <Field label="City & Country" value={cityLocation} onChangeText={setCityLocation} placeholder="Mumbai, India" />
          <Field label="Specialization" value={specialization} onChangeText={setSpecialization} />
          <Field label="Years of Experience" value={experienceYears} onChangeText={setExperienceYears} keyboardType="number-pad" />
          <Field label="Certification Name" value={certificationName} onChangeText={setCertificationName} />
          <Field label="Monthly Fee (INR)" value={monthlyFee} onChangeText={setMonthlyFee} keyboardType="number-pad" />
          <Field label="Coaching Philosophy" value={bio} onChangeText={setBio} multiline />

          <Pressable
            onPress={handleUploadCert}
            disabled={uploading || saving}
            accessibilityRole="button"
            accessibilityState={{ disabled: uploading || saving, busy: uploading }}
            style={[styles.certBtn, { borderColor: Palette.purple }]}
          >
            <Ionicons name="document-attach-outline" size={18} color={Palette.purple} />
            <Text style={{ color: Palette.purple, fontWeight: '700', fontSize: 13 }}>
              {uploading ? 'Uploading certificate…' : certificationUrl ? 'Certificate Uploaded ✓' : 'Upload Certification Image (Optional)'}
            </Text>
          </Pressable>

          <PrimaryButton title="Submit Application" onPress={handleSubmit} loading={saving} disabled={uploading} />
        </GlassCard>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'number-pad' | 'phone-pad';
  multiline?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '700' }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        keyboardType={keyboardType}
        multiline={multiline}
        style={[
          styles.input,
          multiline && { minHeight: 80, textAlignVertical: 'top', paddingVertical: 10 },
          { color: colors.text, borderColor: colors.border },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 4 },
  topTitle: { fontSize: 17, fontWeight: '800' },
  content: { padding: 16, paddingBottom: 40 },
  card: { gap: 12 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  certBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
  },
});

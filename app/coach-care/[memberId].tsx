import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { LiveApi } from '../../src/services/apiClient';
import { Palette } from '../../src/theme/colors';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { withReadTimeout } from '../../src/utils/withReadTimeout';

export default function CoachClientCareScreen() {
  const { memberId } = useLocalSearchParams<{ memberId: string }>();
  const { user } = useAuth();
  return <CoachClientCareEditor key={`${user?.uid || 'signed-out'}:${memberId || 'missing'}`} memberId={memberId} />;
}

function CoachClientCareEditor({ memberId }: { memberId?: string }) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();

  const [summary, setSummary] = useState('');
  const [training, setTraining] = useState('');
  const [nutrition, setNutrition] = useState('');
  const [periodDays, setPeriodDays] = useState('30');
  const [notes, setNotes] = useState<{ id: string; note: string; created_at: number }[]>([]);
  const [newNote, setNewNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const requestId = useRef(0);
  const publishPending = useRef(false);
  const notePending = useRef(false);

  const load = useCallback((includePlan = true) => {
    if (!memberId) return;
    const id = ++requestId.current;
    withReadTimeout(LiveApi.getCoachClientCare(memberId))
      .then((res) => {
        if (id !== requestId.current) return;
        setLoadError(false);
        if (includePlan && res.care) {
          setSummary(res.care.summary || '');
          setTraining(res.care.training || '');
          setNutrition(res.care.nutrition || '');
          setPeriodDays(String(res.care.period_days || 30));
        }
        setNotes(res.notes);
      })
      .catch(() => {
        if (id !== requestId.current) return;
        if (includePlan) setLoadError(true);
        else showToast('Could not refresh notes. Please try again.', 'error');
      })
      .finally(() => { if (id === requestId.current && includePlan) setLoading(false); });
  }, [memberId, showToast]);

  useEffect(() => {
    load();
    return () => { requestId.current += 1; };
  }, [load]);

  const handlePublish = async () => {
    if (!memberId || loading || loadError || publishPending.current) return;
    const days = Number(periodDays);
    if (!Number.isInteger(days) || days < 1) {
      showToast('Enter a valid number of cycle days.', 'error');
      return;
    }
    publishPending.current = true;
    setSaving(true);
    try {
      await LiveApi.saveCoachClientCare(memberId, {
        summary: summary.trim(),
        training: training.trim(),
        nutrition: nutrition.trim(),
        periodDays: days,
        publish: true,
      });
      showToast('Care Plan published to athlete!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      publishPending.current = false;
      setSaving(false);
    }
  };

  const handleAddNote = async () => {
    if (!memberId || loading || loadError || !newNote.trim() || notePending.current) return;
    const note = newNote;
    notePending.current = true;
    setSavingNote(true);
    try {
      await LiveApi.addCoachClientNote(memberId, note.trim());
      setNewNote((current) => current === note ? '' : current);
      load(false);
    } catch {
      showToast('Could not add note. Please try again.', 'error');
    } finally {
      notePending.current = false;
      setSavingNote(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.text }]}>
          Athlete Care Editor (#{memberId})
        </Text>
        <Pressable onPress={() => memberId && router.push({ pathname: '/chat/[uid]', params: { uid: memberId } })}>
          <Ionicons name="chatbubble-outline" size={20} color={Palette.purple} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loading && memberId && <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Loading care plan…</Text>}
        {(loadError || !memberId) && <GlassCard style={styles.card}>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{memberId ? 'Could not load the care plan.' : 'Invalid athlete link.'}</Text>
          {memberId ? <PrimaryButton title="Try again" onPress={() => { setLoading(true); load(); }} /> : null}
        </GlassCard>}
        <GlassCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Training & Nutrition Plan</Text>
          <TextInput
            value={summary}
            editable={!loading && !loadError}
            onChangeText={setSummary}
            placeholder="Plan Summary / Mesocycle Focus"
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
          <TextInput
            value={training}
            editable={!loading && !loadError}
            onChangeText={setTraining}
            placeholder="Training Prescription (splits, RPE, cardio)"
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[styles.area, { color: colors.text, borderColor: colors.border }]}
          />
          <TextInput
            value={nutrition}
            editable={!loading && !loadError}
            onChangeText={setNutrition}
            placeholder="Nutrition & Macro Prescription"
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[styles.area, { color: colors.text, borderColor: colors.border }]}
          />
          <TextInput
            value={periodDays}
            editable={!loading && !loadError}
            onChangeText={setPeriodDays}
            keyboardType="number-pad"
            placeholder="Cycle Days (e.g. 30)"
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
          <PrimaryButton title="Publish Care Plan to Athlete" onPress={handlePublish} loading={saving} disabled={loading || loadError} />
        </GlassCard>

        <GlassCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Private Coach Notes</Text>
          <TextInput
            value={newNote}
            onChangeText={setNewNote}
            placeholder="Add private check-in note..."
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
          <PrimaryButton title="Save Private Note" onPress={handleAddNote} loading={savingNote} disabled={loading || loadError} />
          {notes.map((n) => (
            <View key={n.id} style={[styles.noteRow, { borderColor: colors.border }]}>
              <Text style={{ color: colors.text, fontSize: 13 }}>{n.note}</Text>
            </View>
          ))}
        </GlassCard>
      </ScrollView>
    </SafeAreaView>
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
  topTitle: { fontSize: 16, fontWeight: '800' },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  card: { gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  area: {
    minHeight: 88,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  noteRow: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});

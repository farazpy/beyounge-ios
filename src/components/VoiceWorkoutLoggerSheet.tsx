import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import { useTheme } from '../theme/ThemeContext';
import { useFitness } from '../state/FitnessContext';
import { useToast } from '../state/ToastContext';
import { LiveApi } from '../services/apiClient';
import { Palette } from '../theme/colors';
import { PrimaryButton } from './PrimaryButton';
import { withReadTimeout } from '../utils/withReadTimeout';

interface VoiceWorkoutLoggerSheetProps {
  visible: boolean;
  onClose: () => void;
}

const SAMPLE_PROMPTS = [
  'Bench press 4 sets of 10 at 70kg, incline dumbbell press 3x12 at 24kg',
  'Back squats 5x5 at 100kg and Romanian deadlifts 3x10 at 80kg',
  '30 min incline treadmill run plus 3 sets of 15 hanging leg raises',
];

export function VoiceWorkoutLoggerSheet({
  visible,
  onClose,
}: VoiceWorkoutLoggerSheetProps) {
  const { colors } = useTheme();
  const { saveWorkout } = useFitness();
  const { showToast } = useToast();

  const [text, setText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const parsePending = useRef(false);
  const savePending = useRef(false);
  const workoutRequestId = useRef<string | null>(null);
  const parseVersion = useRef(0);
  const openVersion = useRef(0);
  const [parsed, setParsed] = useState<{
    title: string;
    durationMinutes: number;
    exercises: Array<{ exerciseName: string; sets: Array<{ reps: number; weight: number }> }>;
  } | null>(null);

  useEffect(() => {
    openVersion.current += 1;
    return () => { openVersion.current += 1; parseVersion.current += 1; };
  }, [visible]);

  const updateText = (next: string) => {
    parseVersion.current += 1;
    workoutRequestId.current = null;
    setText(next);
    setParsed(null);
  };

  const handleParse = async () => {
    if (parsePending.current || savePending.current) return;
    if (!text.trim()) {
      showToast('Describe or dictate your workout sets first.', 'error');
      return;
    }
    parsePending.current = true;
    const version = ++parseVersion.current;
    setParsing(true);
    try {
      const workout = await withReadTimeout(LiveApi.parseWorkoutText(text.trim()));
      if (version === parseVersion.current) {
        setParsed(workout);
        if (!workoutRequestId.current) workoutRequestId.current = Crypto.randomUUID();
      }
    } catch (err) {
      if (version === parseVersion.current) showToast(err instanceof Error ? err.message : 'Unable to parse workout', 'error');
    } finally {
      parsePending.current = false;
      setParsing(false);
    }
  };

  const handleSave = async () => {
    if (!parsed || parsePending.current || savePending.current) return;
    savePending.current = true;
    const version = openVersion.current;
    setSaving(true);
    try {
      await saveWorkout({
        title: parsed.title || 'AI Logged Workout',
        durationSeconds: Math.max(300, (parsed.durationMinutes || 40) * 60),
        exercises: parsed.exercises.map((e) => ({
          exerciseName: e.exerciseName,
          sets: e.sets.map((s) => ({
            reps: Number(s.reps || 10),
            weight: Number(s.weight || 0),
            isCompleted: true,
          })),
        })),
      }, workoutRequestId.current || (workoutRequestId.current = Crypto.randomUUID()));
      showToast('Workout logged!', 'workout');
      if (openVersion.current === version) { setText(''); setParsed(null); onClose(); }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="mic-outline" size={20} color={Palette.purple} />
              <Text style={[styles.title, { color: colors.text }]}>AI Natural Workout Logger</Text>
            </View>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 12 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              Type or use iOS keyboard dictation to describe your workout, and AI converts it into structured sets.
            </Text>

            <TextInput
              value={text}
              editable={!saving}
              onChangeText={updateText}
              placeholder="e.g. Bench press 4x10 at 70kg and barbell row 3x12 at 60kg"
              placeholderTextColor={colors.textTertiary}
              multiline
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
              ]}
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {SAMPLE_PROMPTS.map((sample) => (
                <Pressable
                  key={sample}
                  disabled={saving}
                  onPress={() => updateText(sample)}
                  style={[styles.chip, { borderColor: Palette.purple + '55', backgroundColor: Palette.purple + '14' }]}
                >
                  <Text numberOfLines={1} style={{ color: Palette.purple, fontSize: 11, fontWeight: '700', maxWidth: 200 }}>
                    {sample}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <PrimaryButton title="Analyze with AI" onPress={handleParse} loading={parsing} />

            {parsed && (
              <View style={[styles.preview, { borderColor: colors.border, backgroundColor: colors.background }]}>
                <Text style={[styles.prevTitle, { color: colors.text }]}>
                  {parsed.title} · ~{parsed.durationMinutes} min
                </Text>
                {parsed.exercises.map((ex, i) => (
                  <View key={`${ex.exerciseName}_${i}`} style={{ marginTop: 6 }}>
                    <Text style={{ color: Palette.purple, fontWeight: '700', fontSize: 13 }}>
                      • {ex.exerciseName}
                    </Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                      {ex.sets.map((s) => `${s.reps}r × ${s.weight}kg`).join('  |  ')}
                    </Text>
                  </View>
                ))}
                <PrimaryButton
                  title="Save Workout to MySQL"
                  onPress={handleSave}
                  loading={saving}
                  style={{ marginTop: 12 }}
                />
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '82%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 17, fontWeight: '800' },
  input: {
    minHeight: 88,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  preview: { borderWidth: 1, borderRadius: 14, padding: 12 },
  prevTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
});

import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Crypto from 'expo-crypto';
import { useAuth } from '../src/state/AuthContext';
import { useTheme } from '../src/theme/ThemeContext';
import { useAppMode } from '../src/state/ModeContext';
import { useFitness } from '../src/state/FitnessContext';
import { useToast } from '../src/state/ToastContext';
import { LiveApi } from '../src/services/apiClient';
import { WorkoutExerciseLog } from '../src/types/models';
import { Palette, SemanticMetrics } from '../src/theme/colors';
import { GlassCard } from '../src/components/GlassCard';
import { PrimaryButton } from '../src/components/PrimaryButton';

export default function ActiveWorkoutScreen() {
  const { user } = useAuth();
  const { activeWorkout } = useAppMode();
  return <ActiveWorkoutContent key={`${user?.uid || 'signed-out'}:${activeWorkout?.startedAt || 'new'}`} />;
}

function ActiveWorkoutContent() {
  const { colors } = useTheme();
  const { activeWorkout, setActiveWorkout } = useAppMode();
  const { exercises, saveWorkout } = useFitness();
  const { showToast } = useToast();
  const router = useRouter();

  const [title, setTitle] = useState(activeWorkout?.title || 'Strength Session');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restRemaining, setRestRemaining] = useState(0);
  const [restUntil, setRestUntil] = useState<number | null>(activeWorkout?.restUntil ?? null);
  const [items, setItems] = useState<WorkoutExerciseLog[]>(activeWorkout?.exercises ?? [
    {
      exerciseName: exercises[0]?.name || 'Barbell Bench Press',
      sets: [
        { reps: 10, weight: 40, isCompleted: false },
        { reps: 10, weight: 40, isCompleted: false },
        { reps: 8, weight: 45, isCompleted: false },
      ],
    },
  ]);
  const [saving, setSaving] = useState(false);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const finishPending = useRef(false);
  const workoutRequestId = useRef<string | null>(null);
  const templatePending = useRef(false);
  const workoutStart = activeWorkout?.startedAt;

  useEffect(() => {
    if (!workoutStart) return;
    setActiveWorkout({ title, startedAt: workoutStart, exercises: items, restUntil });
  }, [title, items, restUntil, workoutStart, setActiveWorkout]);

  useEffect(() => {
    const start = workoutStart || Date.now();
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [workoutStart]);

  useEffect(() => {
    if (restUntil === null) return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((restUntil - Date.now()) / 1000));
      setRestRemaining(remaining);
      if (remaining === 0) setRestUntil(null);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [restUntil]);

  const formatDuration = (s: number) => {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const toggleSetDone = (exIdx: number, setIdx: number) => {
    Haptics.selectionAsync().catch(() => {});
    const completing = !items[exIdx]?.sets[setIdx]?.isCompleted;
    setItems((prev) =>
      prev.map((ex, i) =>
        i === exIdx
          ? {
              ...ex,
              sets: ex.sets.map((s, j) =>
                j === setIdx ? { ...s, isCompleted: !s.isCompleted } : s
              ),
            }
          : ex
      )
    );
    if (completing) { setRestRemaining(60); setRestUntil(Date.now() + 60000); }
  };

  const updateSetField = (
    exIdx: number,
    setIdx: number,
    field: 'reps' | 'weight',
    val: string
  ) => {
    const num = Number(val) || 0;
    setItems((prev) =>
      prev.map((ex, i) =>
        i === exIdx
          ? {
              ...ex,
              sets: ex.sets.map((s, j) => (j === setIdx ? { ...s, [field]: num } : s)),
            }
          : ex
      )
    );
  };

  const addSet = (exIdx: number) => {
    setItems((prev) =>
      prev.map((ex, i) =>
        i === exIdx
          ? {
              ...ex,
              sets: [
                ...ex.sets,
                {
                  reps: ex.sets[ex.sets.length - 1]?.reps ?? 10,
                  weight: ex.sets[ex.sets.length - 1]?.weight ?? 20,
                  isCompleted: false,
                },
              ],
            }
          : ex
      )
    );
  };

  const addExercise = (name: string) => {
    setItems((prev) => [
      ...prev,
      {
        exerciseName: name,
        sets: [
          { reps: 10, weight: 20, isCompleted: false },
          { reps: 10, weight: 20, isCompleted: false },
        ],
      },
    ]);
  };

  const removeExercise = (index: number) => {
    setItems((previous) => previous.filter((_, i) => i !== index));
  };

  const removeLastSet = (index: number) => {
    setItems((previous) => previous.map((exercise, i) => i === index
      ? { ...exercise, sets: exercise.sets.slice(0, -1) }
      : exercise));
  };

  const handleSaveTemplate = async () => {
    if (templatePending.current) return;
    templatePending.current = true;
    try {
      await LiveApi.createWorkoutTemplate({
        title: title.trim() || 'Custom Routine',
        exercises: items.map((i) => i.exerciseName),
      });
      showToast('Saved as workout template!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save template', 'error');
    } finally {
      templatePending.current = false;
    }
  };

  const handleFinish = async () => {
    if (finishPending.current) return;
    const invalidSet = items.some((exercise) => exercise.sets.some((set) =>
      !Number.isSafeInteger(set.reps) || set.reps < 0 || !Number.isFinite(set.weight) || set.weight < 0
    ));
    if (invalidSet) {
      showToast('Use whole, non-negative reps and a valid non-negative weight for each set.', 'error');
      return;
    }
    finishPending.current = true;
    setSaving(true);
    try {
      if (!workoutRequestId.current) {
        workoutRequestId.current = activeWorkout?.startedAt
          ? `workout-${activeWorkout.startedAt}`
          : `workout-${Crypto.randomUUID()}`;
      }
      await saveWorkout({
        title: title.trim() || 'Workout Session',
        durationSeconds: Math.max(1, workoutStart ? Math.floor((Date.now() - workoutStart) / 1000) : elapsedSec),
        exercises: items,
      }, workoutRequestId.current);
      setActiveWorkout(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast('Workout saved!', 'workout');
      router.back();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save workout', 'error');
    } finally {
      finishPending.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-down" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.centerHead}>
          <Text style={[styles.timerBig, { color: Palette.secondary }]}>
            {formatDuration(elapsedSec)}
          </Text>
          {restRemaining > 0 && (
            <Text style={[styles.restTag, { color: SemanticMetrics.steps }]}>
              Rest: {restRemaining}s
            </Text>
          )}
        </View>
        <Pressable onPress={handleSaveTemplate}>
          <Text style={{ color: Palette.secondary, fontSize: 13, fontWeight: '700' }}>
            Save Tpl
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Workout Title"
          placeholderTextColor={colors.textTertiary}
          style={[
            styles.titleInput,
            { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        />

        {items.map((ex, exIdx) => (
          <GlassCard key={`${ex.exerciseName}-${exIdx}`}>
            <View style={styles.exHead}>
              <Text style={[styles.exName, { color: colors.text }]}>{ex.exerciseName}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${ex.exerciseName}`} onPress={() => removeExercise(exIdx)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </Pressable>
            </View>

            {ex.sets.map((s, setIdx) => (
              <View key={setIdx} style={styles.setRow}>
                <Text style={[styles.setNum, { color: colors.textSecondary }]}>#{setIdx + 1}</Text>
                <SetNumberInput
                  value={s.weight}
                  decimal
                  accessibilityLabel={`${ex.exerciseName}, set ${setIdx + 1}, weight in kilograms`}
                  onChange={(v) => updateSetField(exIdx, setIdx, 'weight', v)}
                  style={[
                    styles.setInput,
                    { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                  ]}
                />
                <Text style={{ color: colors.textTertiary, fontSize: 12 }}>kg ×</Text>
                <SetNumberInput
                  value={s.reps}
                  accessibilityLabel={`${ex.exerciseName}, set ${setIdx + 1}, repetitions`}
                  onChange={(v) => updateSetField(exIdx, setIdx, 'reps', v)}
                  style={[
                    styles.setInput,
                    { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                  ]}
                />
                <Text style={{ color: colors.textTertiary, fontSize: 12 }}>reps</Text>
                <Pressable
                  onPress={() => toggleSetDone(exIdx, setIdx)}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`${ex.exerciseName}, set ${setIdx + 1} completed`}
                  accessibilityState={{ checked: s.isCompleted }}
                  style={[
                    styles.checkBtn,
                    {
                      backgroundColor: s.isCompleted ? SemanticMetrics.steps : colors.fill,
                      borderColor: s.isCompleted ? SemanticMetrics.steps : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="checkmark"
                    size={16}
                    color={s.isCompleted ? '#FFFFFF' : colors.textSecondary}
                  />
                </Pressable>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 20, paddingVertical: 8 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Add a set to ${ex.exerciseName}`} onPress={() => addSet(exIdx)}>
                <Text style={{ color: Palette.secondary, fontSize: 12, fontWeight: '700' }}>+ Add Set</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove last set from ${ex.exerciseName}`} accessibilityState={{ disabled: ex.sets.length === 0 }} disabled={ex.sets.length === 0} onPress={() => removeLastSet(exIdx)}>
                <Text style={{ color: ex.sets.length ? colors.textSecondary : colors.textTertiary, fontSize: 12, fontWeight: '700' }}>− Remove Set</Text>
              </Pressable>
            </View>
          </GlassCard>
        ))}

        <Text style={[styles.addTitle, { color: colors.textSecondary }]}>ADD EXERCISE</Text>
        <TextInput
          value={exerciseSearch}
          onChangeText={setExerciseSearch}
          accessibilityLabel="Search exercises to add"
          placeholder="Search exercises"
          placeholderTextColor={colors.textTertiary}
          autoCorrect={false}
          style={[styles.titleInput, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {exercises.filter((ex) => ex.name.toLowerCase().includes(exerciseSearch.trim().toLowerCase())).map((ex, index) => (
            <Pressable
              key={`${ex.name}-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`Add ${ex.name}`}
              onPress={() => addExercise(ex.name)}
              style={[
                styles.addChip,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="add" size={14} color={Palette.secondary} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{ex.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {exercises.length > 0 && !exercises.some((ex) => ex.name.toLowerCase().includes(exerciseSearch.trim().toLowerCase())) && (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary }}>No matching exercises.</Text>
        )}

        <PrimaryButton
          title="Finish & Save Workout"
          onPress={() => {
            handleFinish().catch(() => {});
          }}
          loading={saving}
          style={{ marginTop: 10 }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function SetNumberInput({ value, decimal = false, accessibilityLabel, onChange, style }: {
  value: number;
  decimal?: boolean;
  accessibilityLabel: string;
  onChange: (value: string) => void;
  style: React.ComponentProps<typeof TextInput>['style'];
}) {
  const [text, setText] = useState(String(value));
  return <TextInput
    value={text}
    accessibilityLabel={accessibilityLabel}
    keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
    onChangeText={(next) => {
      if (!(decimal ? /^\d*(?:\.\d*)?$/ : /^\d*$/).test(next)) return;
      setText(next);
      onChange(next);
    }}
    style={style}
  />;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backBtn: { width: 48 },
  centerHead: { alignItems: 'center' },
  timerBig: { fontSize: 20, fontWeight: '800' },
  restTag: { fontSize: 11, fontWeight: '700' },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  titleInput: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '700',
  },
  exHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  exName: { fontSize: 16, fontWeight: '700' },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  setNum: { width: 24, fontSize: 12, fontWeight: '700' },
  setInput: {
    width: 58,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
  },
  checkBtn: {
    marginLeft: 'auto',
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: 4 },
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    marginRight: 8,
  },
});

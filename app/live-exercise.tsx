import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Speech from 'expo-speech';
import * as Crypto from 'expo-crypto';
import { useAuth } from '../src/state/AuthContext';
import { useFitness } from '../src/state/FitnessContext';
import { useToast } from '../src/state/ToastContext';
import { Palette, SemanticMetrics } from '../src/theme/colors';
import { PrimaryButton } from '../src/components/PrimaryButton';

/**
 * Fullscreen 9:16 Guided Exercise Player with voice cues (mirrors LiveExerciseScreen.kt).
 */
export default function LiveExerciseScreen() {
  const params = useLocalSearchParams<{ name?: string; category?: string }>();
  const { user } = useAuth();
  return <LiveExerciseContent key={`${user?.uid || 'signed-out'}:${params.name || 'guided'}:${params.category || 'strength'}`} />;
}

function LiveExerciseContent() {
  const params = useLocalSearchParams<{ name?: string; category?: string }>();
  const { profile } = useAuth();
  const { saveWorkout } = useFitness();
  const { showToast } = useToast();
  const router = useRouter();

  const exerciseName = params.name || 'Guided Interval Training';
  const category = params.category || 'Strength';

  const [secondsLeft, setSecondsLeft] = useState(45);
  const [isActive, setIsActive] = useState(true);
  const [setNumber, setSetNumber] = useState(1);
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const workoutRequestId = useRef<string | null>(null);

  useEffect(() => {
    if (profile?.voiceRemindersEnabled !== false) {
      Speech.speak(`Starting ${exerciseName}, set ${setNumber}.`, { rate: 1.0 });
    }
    return () => {
      Speech.stop();
    };
  }, [exerciseName, setNumber, profile?.voiceRemindersEnabled]);

  useEffect(() => {
    if (!isActive || secondsLeft <= 0) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          if (profile?.voiceRemindersEnabled !== false) {
            Speech.speak('Set complete! Take a short rest.', { rate: 1.0 });
          }
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [isActive, secondsLeft, profile?.voiceRemindersEnabled]);

  const handleCompleteAndSave = async () => {
    if (savePending.current) return;
    savePending.current = true;
    setSaving(true);
    try {
      if (!workoutRequestId.current) workoutRequestId.current = Crypto.randomUUID();
      await saveWorkout({
        title: `${exerciseName} (Guided)`,
        durationSeconds: Math.max(60, setNumber * 60),
        exercises: [
          {
            exerciseName,
            sets: Array.from({ length: setNumber }, () => ({
              reps: 12,
              weight: 0,
              isCompleted: true,
            })),
          },
        ],
      }, workoutRequestId.current);
      showToast('Guided exercise logged!', 'workout');
      router.back();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save session', 'error');
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  };

  return (
    <LinearGradient colors={['#0E0D18', '#000000']} style={styles.root}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.topRow}>
          <Pressable onPress={() => router.back()} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
          <View style={styles.catPill}>
            <Text style={styles.catText}>{category.toUpperCase()}</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.center}>
          <Text style={styles.setBadge}>SET {setNumber}</Text>
          <Text style={styles.exTitle}>{exerciseName}</Text>

          <View style={styles.timerRing}>
            <Text style={styles.countdown}>{secondsLeft}s</Text>
          </View>

          <View style={styles.controls}>
            <Pressable
              onPress={() => setIsActive((p) => !p)}
              style={[styles.ctrlBtn, { backgroundColor: '#1F1F2D' }]}
            >
              <Ionicons name={isActive ? 'pause' : 'play'} size={24} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => {
                setSetNumber((n) => n + 1);
                setSecondsLeft(45);
                setIsActive(true);
              }}
              style={[styles.ctrlBtn, { backgroundColor: Palette.primary }]}
            >
              <Ionicons name="play-skip-forward" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        <View style={styles.footer}>
          <PrimaryButton title="Finish & Log Session" onPress={handleCompleteAndSave} loading={saving} />
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1, justifyContent: 'space-between', padding: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(99, 102, 241, 0.25)',
  },
  catText: { color: '#ECEAFF', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  center: { alignItems: 'center', gap: 16 },
  setBadge: { color: Palette.secondary, fontSize: 13, fontWeight: '800', letterSpacing: 1.5 },
  exTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', textAlign: 'center' },
  timerRing: {
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 6,
    borderColor: SemanticMetrics.steps,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10,
  },
  countdown: { color: '#FFFFFF', fontSize: 48, fontWeight: '800' },
  controls: { flexDirection: 'row', gap: 16 },
  ctrlBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingBottom: 10 },
});

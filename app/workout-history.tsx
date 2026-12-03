import React, { useMemo, useRef } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/theme/ThemeContext';
import { useAuth } from '../src/state/AuthContext';
import { useFitness } from '../src/state/FitnessContext';
import { useToast } from '../src/state/ToastContext';
import { LiveApi } from '../src/services/apiClient';
import { Palette, SemanticMetrics } from '../src/theme/colors';
import { GlassCard } from '../src/components/GlassCard';

export default function WorkoutHistoryReportScreen() {
  const { user } = useAuth();
  return <WorkoutHistoryContent key={user?.uid || 'signed-out'} />;
}

function WorkoutHistoryContent() {
  const { colors } = useTheme();
  const { workouts, refreshAll, errorMessage, isRefreshing } = useFitness();
  const { showToast } = useToast();
  const router = useRouter();
  const pendingDeletes = useRef(new Set<string>());

  const handleDeleteWorkout = (id: string, title: string) => {
    Alert.alert('Delete Workout', `Delete "${title}" from history?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (pendingDeletes.current.has(id)) return;
          pendingDeletes.current.add(id);
          try {
            await LiveApi.deleteWorkout(id);
            await refreshAll();
            showToast('Workout removed.', 'info');
          } catch {
            showToast('Could not remove workout. Please try again.', 'error');
          } finally {
            pendingDeletes.current.delete(id);
          }
        },
      },
    ]);
  };

  const stats = useMemo(() => {
    let totalMinutes = 0;
    let totalVolumeKg = 0;
    let totalSets = 0;

    for (const w of workouts) {
      totalMinutes += Math.max(1, Math.round((w.durationSeconds || 0) / 60));
      for (const ex of w.exercises || []) {
        for (const s of ex.sets || []) {
          totalSets += 1;
          totalVolumeKg += Number(s.reps || 0) * Number(s.weight || 0);
        }
      }
    }
    return {
      sessions: workouts.length,
      totalMinutes,
      totalVolumeKg: Math.round(totalVolumeKg),
      totalSets,
    };
  }, [workouts]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
          <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Workout Report</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {errorMessage ? (
          <Pressable accessibilityRole="button" disabled={isRefreshing} onPress={() => { void refreshAll(); }}>
            <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary, paddingVertical: 12 }}>
              {isRefreshing ? 'Refreshing workout history…' : 'Some fitness data could not be refreshed. Tap to retry.'}
            </Text>
          </Pressable>
        ) : null}
        {!isRefreshing && !errorMessage && workouts.length === 0 ? (
          <Text style={{ color: colors.textSecondary, paddingVertical: 12 }}>No workouts saved yet.</Text>
        ) : null}
        <View style={styles.grid}>
          <StatTile label="Sessions" value={`${stats.sessions}`} accent={Palette.primary} />
          <StatTile label="Minutes" value={`${stats.totalMinutes}`} accent={Palette.secondary} />
          <StatTile
            label="Volume (kg)"
            value={stats.totalVolumeKg.toLocaleString()}
            accent={SemanticMetrics.steps}
          />
          <StatTile label="Total Sets" value={`${stats.totalSets}`} accent={SemanticMetrics.warm} />
        </View>

        {workouts.map((w) => {
          const exCount = (w.exercises || []).length;
          return (
            <GlassCard key={w.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={[styles.wTitle, { color: colors.text }]}>{w.title}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Text style={[styles.wDur, { color: Palette.secondary }]}>
                    {Math.max(1, Math.round(w.durationSeconds / 60))} min
                  </Text>
                  <Pressable onPress={() => handleDeleteWorkout(w.id, w.title)} accessibilityRole="button" accessibilityLabel={`Delete ${w.title} workout`} hitSlop={8}>
                    <Ionicons name="trash-outline" size={17} color={SemanticMetrics.danger} />
                  </Pressable>
                </View>
              </View>
              <Text style={[styles.wMeta, { color: colors.textSecondary }]}>
                {new Date(w.timestamp).toLocaleString()} • {exCount} exercise(s)
              </Text>
              {(w.exercises || []).map((ex, i) => (
                <Text key={i} style={[styles.exLine, { color: colors.textTertiary }]}>
                  • {ex.exerciseName} ({(ex.sets || []).length} sets)
                </Text>
              ))}
            </GlassCard>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function StatTile({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  const { colors } = useTheme();
  return (
    <GlassCard style={styles.tile}>
      <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.tileVal, { color: accent }]}>{value}</Text>
    </GlassCard>
  );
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
  backBtn: { flexDirection: 'row', alignItems: 'center', width: 60 },
  backText: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '800' },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48%', flexGrow: 1, padding: 14 },
  tileLabel: { fontSize: 12, fontWeight: '600' },
  tileVal: { fontSize: 22, fontWeight: '800', marginTop: 4 },
  card: { padding: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wTitle: { fontSize: 16, fontWeight: '700' },
  wDur: { fontSize: 13, fontWeight: '700' },
  wMeta: { fontSize: 12, marginTop: 3, marginBottom: 6 },
  exLine: { fontSize: 12, marginTop: 2 },
});

import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ExerciseDefinition, WorkoutLog } from '../types/models';
import { useTheme } from '../theme/ThemeContext';
import { Palette, SemanticMetrics } from '../theme/colors';
import { GlassCard } from './GlassCard';

const CATEGORY_COLORS: Record<string, string> = {
  Chest: Palette.primary,
  Back: Palette.secondary,
  Legs: SemanticMetrics.steps,
  Shoulders: SemanticMetrics.warm,
  Arms: Palette.accentLime,
  Core: SemanticMetrics.water,
  Cardio: '#EC4899',
};

/**
 * Displays weekly muscle group training distribution derived from completed workouts.
 */
export function MuscleDistributionChartCard({
  workouts,
  exercises,
}: {
  workouts: WorkoutLog[];
  exercises: ExerciseDefinition[];
}) {
  const { colors } = useTheme();

  const distribution = useMemo(() => {
    const categoryMap = new Map<string, string>();
    for (const ex of exercises) {
      categoryMap.set(ex.name.toLowerCase(), ex.category || 'Strength');
    }

    const counts = new Map<string, number>();
    let totalSets = 0;

    for (const w of workouts.slice(0, 20)) {
      for (const ex of w.exercises || []) {
        const cat = categoryMap.get((ex.exerciseName || '').toLowerCase()) || 'Strength';
        const sets = Math.max(1, (ex.sets || []).length);
        counts.set(cat, (counts.get(cat) || 0) + sets);
        totalSets += sets;
      }
    }

    if (totalSets === 0) return [];
    return Array.from(counts.entries())
      .map(([category, sets]) => ({
        category,
        sets,
        pct: Math.round((sets / totalSets) * 100),
        color: CATEGORY_COLORS[category] || Palette.secondary,
      }))
      .sort((a, b) => b.sets - a.sets)
      .slice(0, 5);
  }, [workouts, exercises]);

  return (
    <GlassCard>
      <Text style={[styles.title, { color: colors.text }]}>Muscle Distribution</Text>
      {distribution.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>
          Complete workouts to visualize muscle focus across Chest, Back, Legs, Shoulders & Core.
        </Text>
      ) : (
        <View style={styles.list}>
          {distribution.map((row) => (
            <View key={row.category} style={styles.item}>
              <View style={styles.rowTop}>
                <Text style={[styles.catLabel, { color: colors.text }]}>{row.category}</Text>
                <Text style={[styles.pctLabel, { color: colors.textSecondary }]}>
                  {row.sets} sets ({row.pct}%)
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.fill }]}>
                <View
                  style={[
                    styles.fill,
                    { width: `${Math.max(6, row.pct)}%`, backgroundColor: row.color },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      )}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  empty: { fontSize: 13, lineHeight: 19 },
  list: { gap: 10 },
  item: { gap: 5 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between' },
  catLabel: { fontSize: 13, fontWeight: '700' },
  pctLabel: { fontSize: 12 },
  track: { height: 7, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useFitness } from '../../src/state/FitnessContext';
import { useAppMode } from '../../src/state/ModeContext';
import { useToast } from '../../src/state/ToastContext';
import { LiveApi } from '../../src/services/apiClient';
import { WorkoutTemplate } from '../../src/types/models';
import { Palette } from '../../src/theme/colors';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { MuscleDistributionChartCard } from '../../src/components/MuscleDistributionChartCard';
import { CoachEarningsPortalView } from '../../src/components/coach/CoachEarningsPortalView';
import { VoiceWorkoutLoggerSheet } from '../../src/components/VoiceWorkoutLoggerSheet';
import { FitnessSyncNotice } from '../../src/components/FitnessSyncNotice';
import { withReadTimeout } from '../../src/utils/withReadTimeout';

export default function ExercisesAndTrainingScreen() {
  const { colors } = useTheme();
  const { profile, refreshProfile } = useAuth();
  const { exercises, workouts, isRefreshing, refreshAll } = useFitness();
  const { activeWorkout, setActiveWorkout } = useAppMode();
  const { showToast } = useToast();
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [templateError, setTemplateError] = useState(false);
  const templateRequest = useRef(0);
  const customPending = useRef(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showVoiceLogger, setShowVoiceLogger] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState('Strength');
  const [savingCustom, setSavingCustom] = useState(false);
  const [showInsights, setShowInsights] = useState(false);

  const isCoach = (profile?.role || '').toLowerCase() === 'coach';

  const loadTemplates = () => {
    const current = ++templateRequest.current;
    withReadTimeout(LiveApi.getWorkoutTemplates())
      .then((items) => { if (current === templateRequest.current) { setTemplates(items); setTemplateError(false); } })
      .catch(() => { if (current === templateRequest.current) setTemplateError(true); });
  };

  useEffect(() => {
    if (!isCoach) loadTemplates();
    return () => { templateRequest.current += 1; };
  }, [isCoach]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const ex of exercises) {
      if (ex.category) set.add(ex.category);
    }
    return Array.from(set);
  }, [exercises]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (selectedCategory !== 'All' && ex.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        (ex.category || '').toLowerCase().includes(q)
      );
    });
  }, [exercises, search, selectedCategory]);

  const handleStartSession = (title: string, templateExercises?: string[]) => {
    if (activeWorkout) {
      showToast('Resuming your active workout.', 'info');
      router.push('/workout-active');
      return;
    }
    setActiveWorkout({
      title,
      startedAt: Date.now(),
      exercises: templateExercises?.map((exerciseName) => ({
        exerciseName,
        sets: [
          { reps: 10, weight: 20, isCompleted: false },
          { reps: 10, weight: 20, isCompleted: false },
        ],
      })),
    });
    router.push('/workout-active');
  };

  const handleCreateCustom = async () => {
    if (customPending.current) return;
    if (!customName.trim()) {
      showToast('Enter exercise name.', 'error');
      return;
    }
    customPending.current = true;
    setSavingCustom(true);
    try {
      await LiveApi.createCustomExercise({
        name: customName.trim(),
        category: customCategory.trim() || 'Strength',
      });
      await refreshAll();
      setCustomName('');
      setShowCustomModal(false);
      showToast('Custom exercise added to library.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save exercise', 'error');
    } finally {
      customPending.current = false;
      setSavingCustom(false);
    }
  };

  const handleRecalcScore = async () => {
    try {
      const res = await LiveApi.recalculateFitnessScore();
      await refreshProfile();
      showToast(`Fitness Score updated: ${res.fitnessScore}`, 'success');
    } catch {
      showToast('Unable to recalculate right now.', 'error');
    }
  };

  if (isCoach) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.kicker, { color: Palette.secondary }]}>COACH EARNINGS</Text>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Earnings & Wallet</Text>
          </View>
        </View>
        <CoachEarningsPortalView />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Dedicated Android Exercises Header: Title + Voice Mic + Create Custom + Report */}
      <View style={styles.headerRow}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Exercises</Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setShowVoiceLogger(true)}
            style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel="Log workout by voice"
          >
            <Ionicons name="mic-outline" size={19} color={Palette.secondary} />
          </Pressable>
          <Pressable
            onPress={() => setShowCustomModal(true)}
            style={[styles.circleBtn, { backgroundColor: colors.primaryContainer, borderColor: `${Palette.secondary}55` }]}
            accessibilityLabel="Create custom exercise"
          >
            <Ionicons name="add" size={20} color={Palette.secondary} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/workout-history')}
            style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel="Workout History Report"
          >
            <Ionicons name="analytics-outline" size={18} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              refreshAll().catch(() => {});
              loadTemplates();
            }}
            tintColor={Palette.secondary}
          />
        }
      >
        <FitnessSyncNotice />
        {templateError && <Pressable accessibilityRole="button" onPress={loadTemplates} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not load workout templates. Tap to retry.</Text>
        </Pressable>}
        {/* Inline Search Box */}
        <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search" size={17} color={colors.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search exercises or muscles"
            placeholderTextColor={colors.textTertiary}
            style={{ flex: 1, color: colors.text, fontSize: 14 }}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={17} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>

        <View style={styles.rowBetween}>
          <Text style={{ color: colors.textSecondary, fontSize: 12.5, fontWeight: '600' }}>
            {filteredExercises.length} {filteredExercises.length === 1 ? 'exercise' : 'exercises'}
          </Text>
          <Pressable
            onPress={() => setShowInsights((v) => !v)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <Ionicons name="stats-chart-outline" size={14} color={Palette.secondary} />
            <Text style={{ color: Palette.secondary, fontSize: 12.5, fontWeight: '700' }}>
              {showInsights ? 'Hide Analytics' : 'Muscle & Score'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.actionGrid}>
          <PrimaryButton
            title="Start Active Workout"
            onPress={() => handleStartSession('Freestyle Training')}
            style={styles.flex}
          />
          <Pressable
            onPress={() => router.push('/live-exercise')}
            style={[
              styles.playerBtn,
              { backgroundColor: colors.primaryContainer, borderColor: Palette.secondary },
            ]}
          >
            <Ionicons name="play" size={17} color={Palette.secondary} />
            <Text style={[styles.playerText, { color: colors.onPrimaryContainer }]}>9:16 Guide</Text>
          </Pressable>
        </View>

        {showInsights && (
          <View style={{ gap: 12 }}>
            <MuscleDistributionChartCard workouts={workouts} exercises={exercises} />
            <GlassCard>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>
                  Fitness Score ({profile?.fitnessScore && profile.fitnessScore > 0 ? profile.fitnessScore : '—'})
                </Text>
                <Pressable
                  onPress={handleRecalcScore}
                  style={[styles.smallBtn, { backgroundColor: colors.fill, borderColor: colors.border }]}
                >
                  <Text style={[styles.smallBtnText, { color: Palette.secondary }]}>Recalculate</Text>
                </Pressable>
              </View>
              <Text style={[styles.scoreExplain, { color: colors.textSecondary }]}>
                Calculated from your last 7 days of MySQL workouts, training duration, and consistency.
              </Text>
            </GlassCard>
          </View>
        )}

        {templates.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
              SAVED TEMPLATES ({templates.length})
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {templates.map((tpl) => (
                <Pressable
                  key={tpl.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Start template ${tpl.title}`}
                  onPress={() => handleStartSession(tpl.title, tpl.exercises)}
                  style={[
                    styles.tplCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.tplTitle, { color: colors.text }]}>{tpl.title}</Text>
                  <Text style={[styles.tplMeta, { color: colors.textSecondary }]}>
                    {tpl.exercises.length} exercises
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScroll}>
          {categories.map((cat) => {
            const active = cat === selectedCategory;
            return (
              <Pressable
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={[
                  styles.catChip,
                  {
                    backgroundColor: active ? Palette.secondary : colors.surface,
                    borderColor: active ? Palette.secondary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? '#FFFFFF' : colors.textSecondary,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filteredExercises.length === 0 ? (
          <GlassCard style={{ alignItems: 'center', paddingVertical: 22, gap: 8 }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>No exercises found</Text>
            <Pressable
              onPress={() => {
                setSearch('');
                setSelectedCategory('All');
              }}
            >
              <Text style={{ color: Palette.secondary, fontWeight: '700', fontSize: 13 }}>
                Clear search and filters
              </Text>
            </Pressable>
          </GlassCard>
        ) : (
          filteredExercises.slice(0, 40).map((ex) => (
            <GlassCard key={ex.name} style={styles.exCard}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[styles.exName, { color: colors.text }]}>{ex.name}</Text>
                  <Text style={[styles.exCat, { color: colors.textSecondary }]}>
                    {ex.category || 'Strength'}
                    {ex.isCustom ? ' • Custom' : ''}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/live-exercise',
                      params: { name: ex.name, category: ex.category || 'Strength' },
                    })
                  }
                  style={[styles.playMini, { backgroundColor: colors.primaryContainer }]}
                >
                  <Ionicons name="play" size={16} color={Palette.secondary} />
                </Pressable>
              </View>
            </GlassCard>
          ))
        )}
      </ScrollView>

      <VoiceWorkoutLoggerSheet visible={showVoiceLogger} onClose={() => setShowVoiceLogger(false)} />

      <Modal visible={showCustomModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <GlassCard style={styles.modalCard}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Add Custom Exercise</Text>
            <TextInput
              value={customName}
              onChangeText={setCustomName}
              placeholder="Exercise name (e.g. Cable Fly)"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border, marginTop: 12 },
              ]}
            />
            <TextInput
              value={customCategory}
              onChangeText={setCustomCategory}
              placeholder="Category (Chest, Back, Legs, Shoulders, Core)"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border, marginTop: 10 },
              ]}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setShowCustomModal(false)}
                style={[styles.cancelBtn, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text>
              </Pressable>
              <PrimaryButton
                title="Save"
                onPress={() => {
                  handleCreateCustom().catch(() => {});
                }}
                loading={savingCustom}
                style={styles.flex}
              />
            </View>
          </GlassCard>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
  },
  kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.9 },
  headerTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 16, gap: 12, paddingBottom: 112 },
  searchBox: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  actionGrid: { flexDirection: 'row', gap: 10 },
  playerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  playerText: { fontSize: 13, fontWeight: '700' },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  smallBtnText: { fontSize: 12, fontWeight: '700' },
  scoreExplain: { fontSize: 12.5, lineHeight: 18, marginTop: 6 },
  section: { gap: 8 },
  sectionHeader: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  tplCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 8,
    minWidth: 145,
  },
  tplTitle: { fontSize: 14, fontWeight: '700' },
  tplMeta: { fontSize: 11.5, marginTop: 2 },
  catScroll: { flexGrow: 0 },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 8,
  },
  exCard: { paddingVertical: 12, paddingHorizontal: 14 },
  exName: { fontSize: 14.5, fontWeight: '700' },
  exCat: { fontSize: 12, marginTop: 2 },
  playMini: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { padding: 18 },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  cancelBtn: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useFitness } from '../../src/state/FitnessContext';
import { useToast } from '../../src/state/ToastContext';
import { LiveApi } from '../../src/services/apiClient';
import { ConsultationSlot } from '../../src/types/models';
import { FitnessRingColors, Palette, SemanticMetrics } from '../../src/theme/colors';
import { DashboardHeader } from '../../src/components/DashboardHeader';
import { GlassCard } from '../../src/components/GlassCard';
import { ActivityRings } from '../../src/components/ActivityRings';
import { GoalReminderCenterSheet } from '../../src/components/GoalReminderCenterSheet';
import { IntakeTab, UnifiedIntakeLogSheet } from '../../src/components/UnifiedIntakeLogSheet';
import { VoiceWorkoutLoggerSheet } from '../../src/components/VoiceWorkoutLoggerSheet';
import { CoachHomePortalView } from '../../src/components/coach/CoachHomePortalView';
import { withReadTimeout } from '../../src/utils/withReadTimeout';
import { clearPendingRequestId, getPendingRequestId, PendingRequest } from '../../src/utils/requestId';

type PeriodFilter = 'TODAY' | 'WEEK' | 'MONTH';
type InlineLoggerTab = 'water' | 'meals' | 'protein' | 'steps';

export default function TrackerScreen() {
  const { user } = useAuth();
  return <TrackerContent key={user?.uid || 'signed-out'} />;
}

function TrackerContent() {
  const { colors, isDark } = useTheme();
  const { profile, user } = useAuth();
  const router = useRouter();
  const {
    summary,
    workouts,
    nutritionLogs,
    activities,
    isRefreshing,
    errorMessage,
    refreshAll,
    logNutrition,
    logManualSteps,
    requestStepTracking,
  } = useFitness();
  const { showToast } = useToast();

  const [period, setPeriod] = useState<PeriodFilter>('TODAY');
  const [inlineTab, setInlineTab] = useState<InlineLoggerTab>('water');
  const [savingQuick, setSavingQuick] = useState(false);
  const quickPending = useRef(false);
  const waterRequest = useRef<PendingRequest | null>(null);
  const stepPermissionPending = useRef(false);
  const [requestingSteps, setRequestingSteps] = useState(false);
  const [showGoalSheet, setShowGoalSheet] = useState(false);
  const [intakeModalTab, setIntakeModalTab] = useState<IntakeTab | null>(null);
  const [showVoiceLogger, setShowVoiceLogger] = useState(false);
  const [showPersonalTracker, setShowPersonalTracker] = useState(false);
  const [consultations, setConsultations] = useState<ConsultationSlot[]>([]);
  const [consultationError, setConsultationError] = useState(false);
  const [consultationAttempt, setConsultationAttempt] = useState(0);

  const isCoach = (profile?.role || '').toLowerCase() === 'coach';

  useEffect(() => {
    if (!user || isCoach) return;
    let active = true;
    withReadTimeout(LiveApi.getUpcomingConsultations())
      .then((items) => { if (active) { setConsultations(items); setConsultationError(false); } })
      .catch(() => { if (active) setConsultationError(true); });
    return () => { active = false; };
  }, [user?.uid, isCoach, consultationAttempt]);

  const periodStats = useMemo(() => {
    if (period === 'TODAY') {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(startOfDay);
      endOfDay.setDate(endOfDay.getDate() + 1);
      return {
        label: 'Today',
        waterMl: summary.waterMl,
        caloriesIntake: summary.caloriesIntake,
        proteinGrams: summary.proteinGrams,
        steps: summary.steps,
        workoutsCount: workouts.filter(
          (w) => Number(w.timestamp || 0) >= startOfDay.getTime() && Number(w.timestamp || 0) < endOfDay.getTime()
        ).length,
      };
    }
    const now = Date.now();
    const cutoff = now - (period === 'WEEK' ? 7 : 30) * 24 * 3600 * 1000;
    const filteredWorkouts = workouts.filter((w) => Number(w.timestamp || 0) >= cutoff && Number(w.timestamp || 0) <= now);
    return {
      label: period === 'WEEK' ? 'Past 7 Days' : 'Past 30 Days',
      waterMl: summary.waterMl,
      caloriesIntake: summary.caloriesIntake,
      proteinGrams: summary.proteinGrams,
      steps: summary.steps,
      workoutsCount: filteredWorkouts.length,
    };
  }, [period, summary, workouts, nutritionLogs]);

  if (isCoach && !showPersonalTracker) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
        <DashboardHeader
          variant="coach"
          coachRefreshing={isRefreshing}
          onRefreshCoach={() => {
            refreshAll().catch(() => {});
          }}
        />
        <CoachHomePortalView onSwitchPersonal={() => setShowPersonalTracker(true)} />
      </SafeAreaView>
    );
  }

  const moveGoal = Math.max(300, Math.round((profile?.dailyCaloriesTarget ?? 2000) * 0.25));
  const exerciseGoal = 45;
  const standGoal = 12;
  const stepsTarget = profile?.dailyStepsTarget ?? 10000;
  const stepsProgress = Math.min(1, summary.steps / Math.max(1, stepsTarget));
  const firstName = (profile?.displayName || profile?.username || 'Athlete').split(' ')[0];
  const totalMinutes = Math.round(
    workouts.reduce((acc, w) => acc + Number(w.durationSeconds || 0), 0) / 60
  );

  const quickWater = async (ml: number) => {
    if (quickPending.current) return;
    quickPending.current = true;
    setSavingQuick(true);
    const log = { type: 'water' as const, name: `Water (${ml} ml)`, amountMl: ml };
    const requestId = getPendingRequestId(waterRequest, JSON.stringify(log));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await logNutrition(log, requestId);
      clearPendingRequestId(waterRequest, requestId);
      showToast(`+${ml} ml Water logged!`, 'water');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log water', 'error');
    } finally {
      quickPending.current = false;
      setSavingQuick(false);
    }
  };

  const quickFoodOrProtein = async (name: string, calories: number, protein: number, carbs = 0, fat = 0) => {
    if (quickPending.current) return;
    quickPending.current = true;
    setSavingQuick(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await logNutrition({
        type: 'food',
        name,
        calories,
        protein,
        carbohydrates: carbs,
        fat,
      });
      showToast(`${name} logged!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log', 'error');
    } finally {
      quickPending.current = false;
      setSavingQuick(false);
    }
  };

  const quickSteps = async (delta: number) => {
    if (quickPending.current) return;
    quickPending.current = true;
    setSavingQuick(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await logManualSteps(summary.steps + delta);
      showToast(`+${delta.toLocaleString()} steps added!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log steps', 'error');
    } finally {
      quickPending.current = false;
      setSavingQuick(false);
    }
  };

  const enableStepTracking = async () => {
    if (stepPermissionPending.current) return;
    stepPermissionPending.current = true;
    setRequestingSteps(true);
    try {
      const result = await requestStepTracking();
      showToast(result === 'granted' ? 'Motion access enabled. Steps will refresh while the app is open.' : result === 'denied' ? 'Motion access was not granted. Check iPhone Settings.' : 'Step tracking is unavailable on this device.', 'info');
    } catch {
      showToast('Could not enable step tracking. Please try again.', 'error');
    } finally {
      stepPermissionPending.current = false;
      setRequestingSteps(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Clean Android LogTab Header: TopLeftModeSelector + Briefing + Goals */}
      <DashboardHeader
        variant="fitme"
        onOpenReminders={() => setShowGoalSheet(true)}
        rightExtra={
          isCoach ? (
            <Pressable
              onPress={() => setShowPersonalTracker(false)}
              style={[styles.coachBackPill, { backgroundColor: `${Palette.secondary}22`, borderColor: Palette.secondary }]}
            >
              <Text style={{ color: Palette.secondary, fontSize: 11.5, fontWeight: '700' }}>Coach Home</Text>
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              refreshAll().catch(() => {});
            }}
            tintColor={Palette.secondary}
          />
        }
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.kicker, { color: Palette.secondary }]}>FITME DAILY OVERVIEW</Text>
            <Text style={[styles.greeting, { color: colors.text }]}>Hey, {firstName}</Text>
          </View>
          <View style={[styles.periodSwitch, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {(['TODAY', 'WEEK', 'MONTH'] as PeriodFilter[]).map((p) => {
              const active = period === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setPeriod(p)}
                  style={[styles.periodBtn, active && { backgroundColor: Palette.secondary }]}
                >
                  <Text
                    style={{
                      color: active ? '#FFF' : colors.textSecondary,
                      fontSize: 11,
                      fontWeight: '700',
                    }}
                  >
                    {p === 'TODAY' ? 'Today' : p === 'WEEK' ? '7D' : '30D'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {errorMessage && (
          <GlassCard style={styles.errorCard}>
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle" size={18} color={SemanticMetrics.danger} />
              <Text style={[styles.errorText, { color: colors.textSecondary }]}>
                {errorMessage}
              </Text>
            </View>
          </GlassCard>
        )}

        {/* Activity Rings Card */}
        <GlassCard style={styles.ringsCard}>
          <View style={styles.ringsRow}>
            <ActivityRings
              moveProgress={summary.caloriesBurned / moveGoal}
              exerciseProgress={summary.activeMinutes / exerciseGoal}
              standProgress={summary.standHours / standGoal}
              size={130}
            />
            <View style={styles.ringStats}>
              <RingMetric
                label="Move"
                value={`${summary.caloriesBurned} / ${moveGoal} kcal`}
                color={FitnessRingColors.move}
                textColor={colors.text}
                mutedColor={colors.textSecondary}
              />
              <RingMetric
                label="Exercise"
                value={`${summary.activeMinutes} / ${exerciseGoal} min`}
                color={FitnessRingColors.exercise}
                textColor={colors.text}
                mutedColor={colors.textSecondary}
              />
              <RingMetric
                label="Stand"
                value={`${summary.standHours} / ${standGoal} hrs`}
                color={FitnessRingColors.stand}
                textColor={colors.text}
                mutedColor={colors.textSecondary}
              />
            </View>
          </View>
        </GlassCard>

        {/* AI Coach Shortcut Card (mirrors Android AiCoachHomeShortcutCard) */}
        <Pressable onPress={() => router.push('/ai-coach')}>
          <GlassCard
            style={[
              styles.aiShortcut,
              {
                backgroundColor: isDark ? '#151026' : '#F4F1FF',
                borderColor: `${Palette.secondary}55`,
              },
            ]}
          >
            <View style={[styles.aiIconBox, { backgroundColor: Palette.secondary }]}>
              <Ionicons name="sparkles" size={20} color="#FFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: Palette.secondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 }}>
                PERSONAL AI COACH
              </Text>
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800', marginTop: 1 }}>
                Ask Nova for splits, macros & recovery
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Palette.secondary} />
          </GlassCard>
        </Pressable>

        {/* Steps Progress Bar */}
        <Pressable onPress={() => setInlineTab('steps')}>
          <GlassCard>
            <View style={styles.stepsTop}>
              <View style={styles.stepsLeft}>
                <View style={[styles.stepsIcon, { backgroundColor: `${SemanticMetrics.steps}22` }]}>
                  <Ionicons name="footsteps" size={20} color={SemanticMetrics.steps} />
                </View>
                <View>
                  <Text style={[styles.tileTitle, { color: colors.textSecondary }]}>Daily Steps</Text>
                  <Text style={[styles.stepsVal, { color: colors.text }]}>
                    {summary.steps.toLocaleString()}{' '}
                    <Text style={{ fontSize: 13, color: colors.textTertiary }}>
                      / {stepsTarget.toLocaleString()}
                    </Text>
                  </Text>
                </View>
              </View>
              <Text style={[styles.pctText, { color: SemanticMetrics.steps }]}>
                {Math.round(stepsProgress * 100)}%
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.fill }]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${Math.round(stepsProgress * 100)}%`,
                    backgroundColor: SemanticMetrics.steps,
                  },
                ]}
              />
            </View>
          </GlassCard>
        </Pressable>

        {/* Inline 4-Tab Segmented Quick Logger (Android LogTab.kt parity) */}
        <GlassCard style={{ gap: 12 }}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Quick Logger</Text>
            <Pressable onPress={() => setShowVoiceLogger(true)} style={styles.voiceChip}>
              <Ionicons name="mic" size={14} color={Palette.secondary} />
              <Text style={{ color: Palette.secondary, fontSize: 11.5, fontWeight: '700' }}>
                Voice AI Log
              </Text>
            </Pressable>
          </View>

          <View style={[styles.segmentedBar, { backgroundColor: colors.fill }]}>
            {(
              [
                { key: 'water', label: 'Water', icon: 'water' },
                { key: 'meals', label: 'Meals', icon: 'restaurant' },
                { key: 'protein', label: 'Protein', icon: 'barbell' },
                { key: 'steps', label: 'Steps', icon: 'walk' },
              ] as const
            ).map((t) => {
              const active = inlineTab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setInlineTab(t.key)}
                  style={[
                    styles.segItem,
                    active && { backgroundColor: Palette.secondary },
                  ]}
                >
                  <Ionicons name={t.icon} size={14} color={active ? '#FFF' : colors.textSecondary} />
                  <Text
                    style={{
                      color: active ? '#FFF' : colors.textSecondary,
                      fontSize: 12,
                      fontWeight: active ? '800' : '600',
                    }}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {inlineTab === 'water' && (
            <View style={styles.quickActionWrap}>
              {[250, 500, 750].map((ml) => (
                <Pressable
                  key={ml}
                  accessibilityRole="button"
                  accessibilityLabel={savingQuick ? 'Logging water' : `Log ${ml} millilitres of water`}
                  accessibilityState={{ disabled: savingQuick, busy: savingQuick }}
                  disabled={savingQuick}
                  onPress={() => {
                    quickWater(ml).catch(() => {});
                  }}
                  style={[styles.presetBtn, { backgroundColor: `${SemanticMetrics.water}18`, borderColor: `${SemanticMetrics.water}45` }]}
                >
                  <Ionicons name="water" size={16} color={SemanticMetrics.water} />
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12.5 }}>{savingQuick ? 'Saving…' : `+${ml} ml`}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: savingQuick, busy: savingQuick }}
                disabled={savingQuick}
                onPress={() => setIntakeModalTab('water')}
                style={[styles.presetBtn, { backgroundColor: colors.fill, borderColor: colors.border }]}
              >
                <Ionicons name="add" size={16} color={colors.text} />
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12.5 }}>Custom</Text>
              </Pressable>
            </View>
          )}

          {inlineTab === 'meals' && (
            <View style={styles.quickActionWrap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={savingQuick ? 'Logging meal' : 'Log oats and whey meal'}
                accessibilityState={{ disabled: savingQuick, busy: savingQuick }}
                disabled={savingQuick}
                onPress={() => {
                  quickFoodOrProtein('Oats & Whey Bowl [Breakfast]', 380, 28, 48, 8).catch(() => {});
                }}
                style={[styles.presetBtn, { backgroundColor: `${SemanticMetrics.warm}18`, borderColor: `${SemanticMetrics.warm}45` }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{savingQuick ? 'Saving…' : 'Oats + Whey (380 kcal)'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={savingQuick ? 'Logging meal' : 'Log chicken bowl meal'}
                accessibilityState={{ disabled: savingQuick, busy: savingQuick }}
                disabled={savingQuick}
                onPress={() => {
                  quickFoodOrProtein('Chicken & Rice Bowl [Lunch]', 520, 42, 54, 11).catch(() => {});
                }}
                style={[styles.presetBtn, { backgroundColor: `${SemanticMetrics.warm}18`, borderColor: `${SemanticMetrics.warm}45` }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{savingQuick ? 'Saving…' : 'Chicken Bowl (520 kcal)'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: savingQuick, busy: savingQuick }}
                disabled={savingQuick}
                onPress={() => setIntakeModalTab('food')}
                style={[styles.presetBtn, { backgroundColor: Palette.secondary, borderColor: Palette.secondary }]}
              >
                <Ionicons name="search" size={14} color="#FFF" />
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>{savingQuick ? 'Saving…' : 'Search Food'}</Text>
              </Pressable>
            </View>
          )}

          {inlineTab === 'protein' && (
            <View style={styles.quickActionWrap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={savingQuick ? 'Logging protein' : 'Log a whey protein shake'}
                accessibilityState={{ disabled: savingQuick, busy: savingQuick }}
                disabled={savingQuick}
                onPress={() => {
                  quickFoodOrProtein('Whey Protein Shake (1 Scoop) [Snack]', 130, 25, 3, 2).catch(() => {});
                }}
                style={[styles.presetBtn, { backgroundColor: `${Palette.secondary}1C`, borderColor: `${Palette.secondary}45` }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{savingQuick ? 'Saving…' : '+25g Shake'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={savingQuick ? 'Logging protein' : 'Log lean protein'}
                accessibilityState={{ disabled: savingQuick, busy: savingQuick }}
                disabled={savingQuick}
                onPress={() => {
                  quickFoodOrProtein('Paneer / Chicken Breast (150g)', 250, 32, 4, 10).catch(() => {});
                }}
                style={[styles.presetBtn, { backgroundColor: `${Palette.secondary}1C`, borderColor: `${Palette.secondary}45` }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{savingQuick ? 'Saving…' : '+32g Lean'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: savingQuick, busy: savingQuick }}
                disabled={savingQuick}
                onPress={() => setIntakeModalTab('protein')}
                style={[styles.presetBtn, { backgroundColor: colors.fill, borderColor: colors.border }]}
              >
                <Ionicons name="add" size={15} color={colors.text} />
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>Custom</Text>
              </Pressable>
            </View>
          )}

          {inlineTab === 'steps' && (
            <View style={styles.quickActionWrap}>
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: requestingSteps, busy: requestingSteps }} disabled={requestingSteps} onPress={() => { void enableStepTracking(); }} style={[styles.presetBtn, { backgroundColor: colors.fill, borderColor: colors.border }]}>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{requestingSteps ? 'Enabling…' : 'Enable step tracking'}</Text>
              </Pressable>
              {[1500, 3000, 5000].map((s) => (
                <Pressable
                  key={s}
                  accessibilityRole="button"
                  accessibilityLabel={savingQuick ? 'Logging steps' : `Add ${s.toLocaleString()} steps`}
                  accessibilityState={{ disabled: savingQuick, busy: savingQuick }}
                  disabled={savingQuick}
                  onPress={() => {
                    quickSteps(s).catch(() => {});
                  }}
                  style={[styles.presetBtn, { backgroundColor: `${SemanticMetrics.steps}18`, borderColor: `${SemanticMetrics.steps}45` }]}
                >
                  <Ionicons name="walk" size={15} color={SemanticMetrics.steps} />
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{savingQuick ? 'Saving…' : `+${s.toLocaleString()}`}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: savingQuick, busy: savingQuick }}
                disabled={savingQuick}
                onPress={() => setIntakeModalTab('steps')}
                style={[styles.presetBtn, { backgroundColor: colors.fill, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>Custom</Text>
              </Pressable>
            </View>
          )}
        </GlassCard>

        {/* Period Summary Tiles */}
        <View style={styles.grid}>
          <MetricTile
            title="Water (Today)"
            value={`${periodStats.waterMl} ml`}
            target={`/ ${profile?.dailyWaterTarget ?? 2500} ml/d`}
            icon="water"
            accent={SemanticMetrics.water}
            onPress={() => setIntakeModalTab('water')}
          />
          <MetricTile
            title="Calories (Today)"
            value={`${periodStats.caloriesIntake}`}
            target={`/ ${profile?.dailyCaloriesTarget ?? 2000} kcal/d`}
            icon="flame-outline"
            accent={SemanticMetrics.warm}
            onPress={() => setIntakeModalTab('food')}
          />
          <MetricTile
            title="Protein (Today)"
            value={`${periodStats.proteinGrams} g`}
            target={`/ ${profile?.dailyProteinTarget ?? 150} g/d`}
            icon="barbell-outline"
            accent={SemanticMetrics.protein}
            onPress={() => setIntakeModalTab('protein')}
          />
          <MetricTile
            title={`Workouts (${periodStats.label})`}
            value={`${periodStats.workoutsCount}`}
            target={`${totalMinutes}m total logged`}
            icon="trophy-outline"
            accent={Palette.emerald}
            onPress={() => router.push('/workout-history')}
          />
        </View>

        {consultationError && <Pressable accessibilityRole="button" onPress={() => setConsultationAttempt((value) => value + 1)}><Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary, paddingVertical: 10 }}>Could not refresh consultations. Tap to retry.</Text></Pressable>}
        {consultations.length > 0 && (
          <GlassCard>
            <Text style={[styles.sectionTitle, { color: Palette.emerald, marginBottom: 6 }]}>
              Upcoming 1:1 Video Consultations
            </Text>
            {consultations.map((c) => (
              <View key={c.id} style={[styles.workoutRow, { borderTopColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.workoutTitle, { color: colors.text }]}>
                    {c.focus || 'Coaching Call'}
                  </Text>
                  <Text style={[styles.workoutMeta, { color: colors.textSecondary }]}>
                    {new Date(Number(c.start_ms)).toLocaleString()}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/video-call/[roomName]',
                      params: { roomName: `consult_${c.id}` },
                    })
                  }
                  style={{
                    backgroundColor: Palette.secondary,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 10,
                  }}
                >
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Join</Text>
                </Pressable>
              </View>
            ))}
          </GlassCard>
        )}

        <GlassCard>
          <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 6 }]}>
            Activity Timeline
          </Text>
          {activities.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              Your logged meals, water, steps, and workouts will appear here.
            </Text>
          ) : (
            activities.slice(0, 6).map((act) => (
              <View key={act.id} style={[styles.workoutRow, { borderTopColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.workoutTitle, { color: colors.text }]}>
                    {String(act.metadataObj?.name || act.metadataObj?.title || act.eventType)}
                  </Text>
                  <Text style={[styles.workoutMeta, { color: colors.textSecondary }]}>
                    {act.eventType} • {new Date(act.timestamp).toLocaleTimeString()}
                  </Text>
                </View>
                <Ionicons name="checkmark-circle" size={18} color={Palette.secondary} />
              </View>
            ))
          )}
        </GlassCard>
      </ScrollView>

      <GoalReminderCenterSheet visible={showGoalSheet} onClose={() => setShowGoalSheet(false)} />
      <UnifiedIntakeLogSheet
        visible={intakeModalTab !== null}
        initialTab={intakeModalTab ?? 'food'}
        onClose={() => setIntakeModalTab(null)}
      />
      <VoiceWorkoutLoggerSheet visible={showVoiceLogger} onClose={() => setShowVoiceLogger(false)} />
    </SafeAreaView>
  );
}

function RingMetric({
  label,
  value,
  color,
  textColor,
  mutedColor,
}: {
  label: string;
  value: string;
  color: string;
  textColor: string;
  mutedColor: string;
}) {
  return (
    <View style={styles.ringStatRow}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <View>
        <Text style={[styles.ringLabel, { color: mutedColor }]}>{label}</Text>
        <Text style={[styles.ringValue, { color: textColor }]}>{value}</Text>
      </View>
    </View>
  );
}

function MetricTile({
  title,
  value,
  target,
  icon,
  accent,
  onPress,
}: {
  title: string;
  value: string;
  target: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={styles.tileWrap}>
      <GlassCard style={styles.tile}>
        <View style={styles.tileHeader}>
          <Text numberOfLines={1} style={[styles.tileTitle, { color: colors.textSecondary, flex: 1 }]}>
            {title}
          </Text>
          <Ionicons name={icon} size={17} color={accent} />
        </View>
        <Text style={[styles.tileValue, { color: colors.text }]}>{value}</Text>
        <Text style={[styles.tileTarget, { color: colors.textTertiary }]}>{target}</Text>
      </GlassCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 13, paddingBottom: 112 },
  coachBackPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.9 },
  greeting: { fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  periodSwitch: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    borderWidth: 1,
    gap: 2,
  },
  periodBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  errorCard: { padding: 12 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  errorText: { fontSize: 12.5, flex: 1 },
  ringsCard: { padding: 16 },
  ringsRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  ringStats: { flex: 1, gap: 10 },
  ringStatRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  ringLabel: { fontSize: 11.5, fontWeight: '600' },
  ringValue: { fontSize: 13.5, fontWeight: '800' },
  aiShortcut: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  aiIconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepsTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepsLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepsIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepsVal: { fontSize: 20, fontWeight: '800' },
  pctText: { fontSize: 15, fontWeight: '800' },
  track: { height: 7, borderRadius: 4, overflow: 'hidden', marginTop: 12 },
  fill: { height: '100%', borderRadius: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  voiceChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  segmentedBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    gap: 4,
  },
  segItem: {
    flex: 1,
    height: 36,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  quickActionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tileWrap: { width: '48.2%' },
  tile: { padding: 14, gap: 4 },
  tileHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileTitle: { fontSize: 12, fontWeight: '700' },
  tileValue: { fontSize: 21, fontWeight: '900', marginTop: 2 },
  tileTarget: { fontSize: 11 },
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  workoutTitle: { fontSize: 13.5, fontWeight: '700' },
  workoutMeta: { fontSize: 11.5, marginTop: 1 },
  emptyText: { fontSize: 13 },
});

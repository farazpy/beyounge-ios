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
import { Palette, SemanticMetrics } from '../../src/theme/colors';
import {
  DEFAULT_DIET_PREFS,
  DietPrefsStorage,
  ExtendedDietPrefs,
} from '../../src/services/dietPrefsStorage';
import { NutritionLog } from '../../src/types/models';
import { GlassCard } from '../../src/components/GlassCard';
import { DietCustomizerSheet } from '../../src/components/DietCustomizerSheet';
import { IntakeTab, UnifiedIntakeLogSheet } from '../../src/components/UnifiedIntakeLogSheet';
import { CoachAthletesPortalView } from '../../src/components/coach/CoachAthletesPortalView';
import { FitnessSyncNotice } from '../../src/components/FitnessSyncNotice';
import { clearPendingRequestId, getPendingRequestId, PendingRequest } from '../../src/utils/requestId';

interface SupplementPreset {
  id: string;
  name: string;
  dosage: string;
  calories: number;
  protein: number;
}

const DEFAULT_SUPPLEMENTS: SupplementPreset[] = [
  { id: 'whey', name: 'Whey Protein Isolate', dosage: '1 scoop', calories: 120, protein: 25 },
  { id: 'creatine', name: 'Creatine Monohydrate', dosage: '5g daily', calories: 0, protein: 0 },
  { id: 'omega3', name: 'Omega-3 Fish Oil', dosage: '2 caps', calories: 20, protein: 0 },
  { id: 'multi', name: 'Multivitamin & D3', dosage: '1 tab', calories: 0, protein: 0 },
];

export default function DietScreen() {
  const { colors, isDark } = useTheme();
  const { profile, user } = useAuth();
  const { summary, nutritionLogs, isRefreshing, refreshAll, logNutrition, removeNutritionLog } =
    useFitness();
  const { showToast } = useToast();
  const supplementPending = useRef(false);
  const quickLogPending = useRef(false);
  const waterRequest = useRef<PendingRequest | null>(null);
  const [supplementSaving, setSupplementSaving] = useState(false);
  const [waterSaving, setWaterSaving] = useState(false);
  const router = useRouter();

  const [prefs, setPrefs] = useState<ExtendedDietPrefs>(DEFAULT_DIET_PREFS);
  const [takenSupps, setTakenSupps] = useState<string[]>([]);
  const [supplementReadKey, setSupplementReadKey] = useState('');
  const [supplementReadError, setSupplementReadError] = useState('');
  const [supplementRetry, setSupplementRetry] = useState(0);
  const supplementScope = useRef('');
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [intakeTab, setIntakeTab] = useState<IntakeTab | null>(null);

  const isCoach = (profile?.role || '').toLowerCase() === 'coach';

  useEffect(() => {
    DietPrefsStorage.load().then(setPrefs).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    let current = true;
    const key = `${user.uid}:${summary.dateKey}`;
    supplementScope.current = key;
    DietPrefsStorage.loadTakenSupplements(user.uid, summary.dateKey)
      .then((items) => { if (current) { setTakenSupps(items); setSupplementReadKey(key); setSupplementReadError(''); } })
      .catch(() => { if (current) setSupplementReadError(key); });
    return () => { current = false; };
  }, [user?.uid, summary.dateKey, supplementRetry]);

  const supplementsReady = !!user?.uid && supplementReadKey === `${user.uid}:${summary.dateKey}`;

  const updatePrefs = (next: ExtendedDietPrefs) => {
    setPrefs(next);
    void DietPrefsStorage.save(next).catch(() => showToast('Could not save diet layout preferences.', 'error'));
  };

  const totals = useMemo(() => {
    let carbs = 0;
    let fat = 0;
    let fiber = 0;
    for (const log of nutritionLogs) {
      carbs += Number(log.carbohydrates || 0);
      fat += Number(log.fat || 0);
      fiber += Number(log.fiber || 0);
    }
    return { carbs, fat, fiber };
  }, [nutritionLogs]);

  const foodLogs = useMemo(
    () => nutritionLogs.filter((l) => l.type !== 'water'),
    [nutritionLogs]
  );

  const waterLogs = useMemo(
    () => nutritionLogs.filter((l) => l.type === 'water'),
    [nutritionLogs]
  );

  const groupedMeals = useMemo(() => {
    const groups: Record<'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks', NutritionLog[]> = {
      Breakfast: [],
      Lunch: [],
      Dinner: [],
      Snacks: [],
    };
    for (const log of foodLogs) {
      const lower = (log.name || '').toLowerCase();
      if (lower.includes('breakfast')) groups.Breakfast.push(log);
      else if (lower.includes('lunch') || lower.includes('meal 1')) groups.Lunch.push(log);
      else if (lower.includes('dinner') || lower.includes('meal 2')) groups.Dinner.push(log);
      else groups.Snacks.push(log);
    }
    return groups;
  }, [foodLogs]);

  const calTarget = profile?.dailyCaloriesTarget ?? 2000;
  const proteinTarget = profile?.dailyProteinTarget ?? 150;
  const carbsTarget = Math.round((calTarget * 0.45) / 4);
  const fatTarget = Math.round((calTarget * 0.25) / 9);
  const fiberTarget = 30;
  const waterTarget = profile?.dailyWaterTarget ?? 2500;
  const waterProgress = Math.min(1, Math.max(0, summary.waterMl / Math.max(1, waterTarget)));
  const waterRemaining = Math.max(0, waterTarget - summary.waterMl);

  const quickWater = async (ml: number) => {
    if (quickLogPending.current) return;
    quickLogPending.current = true;
    setWaterSaving(true);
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
      quickLogPending.current = false;
      setWaterSaving(false);
    }
  };

  const undoLastWater = async () => {
    if (quickLogPending.current) return;
    const last = waterLogs[0];
    if (!last) {
      showToast('No water entries to undo today.', 'info');
      return;
    }
    quickLogPending.current = true;
    setWaterSaving(true);
    try {
      await removeNutritionLog(last.id);
      showToast(`Undid +${last.amountMl || 250} ml`, 'info');
    } catch {
      showToast('Could not undo water entry. Please try again.', 'error');
    } finally {
      quickLogPending.current = false;
      setWaterSaving(false);
    }
  };

  const toggleSupplement = async (supp: SupplementPreset) => {
    if (!user?.uid || !supplementsReady || supplementPending.current) return;
    supplementPending.current = true;
    setSupplementSaving(true);
    const scope = supplementScope.current;
    const isTaken = takenSupps.includes(supp.id);
    const next = isTaken ? takenSupps.filter((x) => x !== supp.id) : [...takenSupps, supp.id];
    try {
    if (!isTaken) {
      await logNutrition({
        type: 'food',
        name: `${supp.name} (${supp.dosage}) [Supplement]`,
        calories: supp.calories,
        protein: supp.protein,
      });
    } else {
      const expectedName = `${supp.name} (${supp.dosage}) [Supplement]`;
      const matched = nutritionLogs.find((l) => l.name === expectedName);
      if (matched) await removeNutritionLog(matched.id);
    }
    if (supplementScope.current === scope) setTakenSupps(next);
    try {
      await DietPrefsStorage.saveTakenSupplements(user.uid, summary.dateKey, next);
      showToast(isTaken ? `${supp.name} unmarked` : `${supp.name} logged!`, isTaken ? 'info' : 'success');
    } catch {
      showToast('Nutrition was updated, but the supplement checklist could not be saved.', 'error');
    }
    } catch {
      showToast('Could not update supplement. Please try again.', 'error');
    } finally {
      supplementPending.current = false;
      setSupplementSaving(false);
    }
  };

  const repeatMeal = async (item: NutritionLog) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
    await logNutrition({
      type: item.type === 'water' ? 'water' : 'food',
      name: item.name,
      calories: item.calories,
      protein: item.protein,
      carbohydrates: item.carbohydrates,
      fat: item.fat,
    });
    showToast(`Logged ${item.name} again!`, 'success');
    } catch {
      showToast('Could not repeat meal. Please try again.', 'error');
    }
  };

  if (isCoach) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.kicker, { color: Palette.secondary }]}>COACH ROSTER</Text>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Athletes</Text>
          </View>
        </View>
        <CoachAthletesPortalView />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Dedicated Android Diet & Fuel Header (NO ModeSelector, NO Shop, NO Chat) */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Diet & Fuel</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 1 }}>
            {summary.dateKey} • {foodLogs.length} {foodLogs.length === 1 ? 'meal' : 'meals'} •{' '}
            {summary.waterMl} ml
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setShowCustomizer(true)}
            style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel="Customize Diet"
          >
            <Ionicons name="options-outline" size={18} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/ai-coach')}
            style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel="AI Meal Scan"
          >
            <Ionicons name="camera-outline" size={18} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={() => setIntakeTab('food')}
            style={[styles.logPill, { backgroundColor: Palette.emerald }]}
          >
            <Ionicons name="add" size={16} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>Log</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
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
        <FitnessSyncNotice />
        {/* Quick Action Chips */}
        {prefs.showQuickChips && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setIntakeTab('food')}
              style={[styles.qChip, { backgroundColor: isDark ? '#06281E' : '#ECFDF5', borderColor: `${Palette.emerald}55` }]}
            >
              <Ionicons name="restaurant" size={15} color={Palette.emerald} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Log Meal</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                logNutrition({
                  type: 'food',
                  name: 'Whey Protein Shake (1 Scoop) [Snack]',
                  calories: 130,
                  protein: 25,
                  carbohydrates: 3,
                  fat: 2,
                })
                  .then(() => showToast('+25g Protein logged!', 'success'))
                  .catch(() => showToast('Could not log protein. Please try again.', 'error'));
              }}
              style={[styles.qChip, { backgroundColor: isDark ? '#211347' : '#F3E8FF', borderColor: `${Palette.secondary}55` }]}
            >
              <Ionicons name="barbell" size={15} color={Palette.secondary} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>+25g Protein</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/ai-coach')}
              style={[styles.qChip, { backgroundColor: `${Palette.primary}18`, borderColor: `${Palette.primary}45` }]}
            >
              <Ionicons name="sparkles" size={15} color={Palette.primary} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>AI Meal Advice</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                quickWater(250).catch(() => {});
              }}
              disabled={waterSaving}
              accessibilityRole="button"
              accessibilityLabel="Log 250 milliliters of water"
              accessibilityState={{ disabled: waterSaving }}
              style={[styles.qChip, { backgroundColor: isDark ? '#0A243D' : '#E0F2FE', borderColor: `${SemanticMetrics.water}55` }]}
            >
              <Ionicons name="water" size={15} color={SemanticMetrics.water} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>+250ml Water</Text>
            </Pressable>
          </ScrollView>
        )}

        {/* Expanded Daily Energy & Macro Progress Bars */}
        {prefs.showMacros && (
          <GlassCard style={{ gap: 12 }}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={{ color: Palette.secondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 }}>
                  DAILY ENERGY
                </Text>
                <Text style={[styles.energyBig, { color: colors.text }]}>
                  {summary.caloriesIntake}{' '}
                  <Text style={{ fontSize: 14, color: colors.textSecondary }}>/ {calTarget} kcal</Text>
                </Text>
              </View>
              <Text style={{ color: Palette.emerald, fontWeight: '800', fontSize: 13 }}>
                {Math.max(0, calTarget - summary.caloriesIntake)} left
              </Text>
            </View>

            <View style={styles.macroBarRow}>
              <MacroProgressPill
                label="Protein"
                current={summary.proteinGrams}
                target={proteinTarget}
                color={Palette.secondary}
              />
              <MacroProgressPill
                label="Carbs"
                current={totals.carbs}
                target={carbsTarget}
                color="#3B82F6"
              />
              <MacroProgressPill
                label="Fats"
                current={totals.fat}
                target={fatTarget}
                color={SemanticMetrics.warm}
              />
              <MacroProgressPill
                label="Fiber"
                current={totals.fiber}
                target={fiberTarget}
                color={Palette.emerald}
              />
            </View>
          </GlassCard>
        )}

        {/* Hydration progress and explicit logging actions */}
        {prefs.showWater && (
          <GlassCard style={{ gap: 14 }}>
            <View style={styles.rowBetween}>
              <View style={styles.rowIcon}>
                <View style={[styles.waterIcon, { backgroundColor: `${SemanticMetrics.water}1C` }]}><Ionicons name="water" size={20} color={SemanticMetrics.water} /></View>
                <View>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>Hydration</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>Your daily water goal</Text>
                </View>
              </View>
              <Text style={[styles.waterPercent, { color: SemanticMetrics.water }]}>{Math.round(waterProgress * 100)}%</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={{ color: colors.text, fontSize: 24, fontWeight: '800' }}>{summary.waterMl.toLocaleString()} <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600' }}>ml</Text></Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>of {waterTarget.toLocaleString()} ml</Text>
            </View>
            <View accessibilityRole="progressbar" accessibilityLabel="Daily water goal" accessibilityValue={{ min: 0, max: Math.max(1, waterTarget), now: Math.min(summary.waterMl, Math.max(1, waterTarget)), text: `${summary.waterMl} of ${waterTarget} milliliters` }} style={[styles.waterTrack, { backgroundColor: colors.fill }]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${Math.round(waterProgress * 100)}%`,
                    backgroundColor: SemanticMetrics.water,
                  },
                ]}
              />
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{waterRemaining > 0 ? `${waterRemaining.toLocaleString()} ml to reach your goal` : 'Daily goal reached'}</Text>
            {prefs.showHydrationCups && <View style={styles.waterSegments} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {Array.from({ length: 8 }, (_, index) => <View key={index} style={[styles.waterSegment, { backgroundColor: index < Math.round(waterProgress * 8) ? SemanticMetrics.water : colors.fill }]} />)}
            </View>}
            <View style={styles.waterActions}>
              {[250, 500].map((amount) => <Pressable key={amount} accessibilityRole="button" accessibilityLabel={`Log ${amount} milliliters of water`} accessibilityState={{ disabled: waterSaving }} disabled={waterSaving} onPress={() => { void quickWater(amount); }} style={[styles.waterAction, { backgroundColor: `${SemanticMetrics.water}1A`, opacity: waterSaving ? 0.5 : 1 }]}><Ionicons name="add" size={16} color={SemanticMetrics.water} /><Text style={{ color: SemanticMetrics.water, fontWeight: '700', fontSize: 13 }}>{amount} ml</Text></Pressable>)}
              <Pressable accessibilityRole="button" accessibilityLabel="Log a custom amount of water" accessibilityState={{ disabled: waterSaving }} disabled={waterSaving} onPress={() => setIntakeTab('water')} style={[styles.waterAction, { backgroundColor: colors.fill, opacity: waterSaving ? 0.5 : 1 }]}><Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>Custom</Text></Pressable>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Undo last water entry" accessibilityState={{ disabled: waterSaving || waterLogs.length === 0 }} disabled={waterSaving || waterLogs.length === 0} onPress={() => { void undoLastWater(); }} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', opacity: waterSaving || !waterLogs.length ? 0.4 : 1 }}><Ionicons name="arrow-undo-outline" size={16} color={colors.textSecondary} /><Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>{waterSaving ? 'Updating…' : 'Undo last entry'}</Text></Pressable>
          </GlassCard>
        )}

        {/* Daily Supplements Checklist */}
        {prefs.showSupplements && (
          <GlassCard style={{ gap: 10 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Daily Supplements</Text>
            {supplementReadError === `${user?.uid}:${summary.dateKey}` ? <Pressable accessibilityRole="button" onPress={() => { setSupplementReadError(''); setSupplementRetry((value) => value + 1); }}><Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary, paddingVertical: 8 }}>Could not load supplement checklist. Tap to retry.</Text></Pressable> : null}
            <View style={styles.suppGrid}>
              {DEFAULT_SUPPLEMENTS.map((supp) => {
                const taken = takenSupps.includes(supp.id);
                return (
                  <Pressable
                    key={supp.id}
                    disabled={supplementSaving || !supplementsReady}
                    accessibilityRole="button"
                    accessibilityLabel={`${supp.name}, ${taken ? 'taken' : 'not taken'}`}
                    accessibilityState={{ disabled: supplementSaving || !supplementsReady, selected: taken }}
                    onPress={() => {
                      toggleSupplement(supp).catch(() => {});
                    }}
                    style={[
                      styles.suppTile,
                      {
                        backgroundColor: taken ? `${Palette.emerald}1A` : colors.fill,
                        borderColor: taken ? Palette.emerald : colors.border,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <Text numberOfLines={1} style={{ color: colors.text, fontWeight: '700', fontSize: 12.5, flex: 1 }}>
                        {supp.name}
                      </Text>
                      <Ionicons
                        name={taken ? 'checkmark-circle' : 'ellipse-outline'}
                        size={17}
                        color={taken ? Palette.emerald : colors.textTertiary}
                      />
                    </View>
                    <Text style={{ color: colors.textSecondary, fontSize: 11 }}>{supp.dosage}</Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassCard>
        )}

        {/* Meal Slots with 1-Tap Repeat & Delete */}
        {prefs.showMealSlots &&
          (['Breakfast', 'Lunch', 'Dinner', 'Snacks'] as const).map((slot) => {
            const items = groupedMeals[slot];
            const slotCal = items.reduce((acc, i) => acc + Number(i.calories || 0), 0);
            return (
              <GlassCard key={slot}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>{slot}</Text>
                  <Text style={[styles.slotCal, { color: colors.textSecondary }]}>
                    {slotCal} kcal
                  </Text>
                </View>
                {items.length === 0 ? (
                  <Pressable onPress={() => setIntakeTab('food')} style={styles.emptySlot}>
                    <Text style={[styles.emptyText, { color: Palette.secondary }]}>
                      + Add {slot.toLowerCase()} entry
                    </Text>
                  </Pressable>
                ) : (
                  items.map((entry) => (
                    <View
                      key={entry.id}
                      style={[styles.entryRow, { borderTopColor: colors.border }]}
                    >
                      <View style={styles.entryInfo}>
                        <Text style={[styles.entryName, { color: colors.text }]}>{entry.name}</Text>
                        <Text style={[styles.entryMeta, { color: colors.textSecondary }]}>
                          {entry.calories} kcal • {entry.protein}g P • {entry.carbohydrates}g C •{' '}
                          {entry.fat}g F
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Pressable onPress={() => { repeatMeal(entry).catch(() => {}); }} hitSlop={8}>
                          <Ionicons name="repeat" size={18} color={Palette.emerald} />
                        </Pressable>
                        <Pressable onPress={() => { removeNutritionLog(entry.id).catch(() => showToast('Could not remove meal. Please try again.', 'error')); }} hitSlop={8}>
                          <Ionicons name="trash-outline" size={17} color={colors.textSecondary} />
                        </Pressable>
                      </View>
                    </View>
                  ))
                )}
              </GlassCard>
            );
          })}
      </ScrollView>

      <DietCustomizerSheet
        visible={showCustomizer}
        prefs={prefs}
        onChange={updatePrefs}
        onClose={() => setShowCustomizer(false)}
      />
      <UnifiedIntakeLogSheet
        visible={intakeTab !== null}
        initialTab={intakeTab ?? 'food'}
        onClose={() => setIntakeTab(null)}
      />
    </SafeAreaView>
  );
}

function MacroProgressPill({
  label,
  current,
  target,
  color,
}: {
  label: string;
  current: number;
  target: number;
  color: string;
}) {
  const { colors, isDark } = useTheme();
  const pct = Math.min(100, Math.round((current / Math.max(1, target)) * 100));
  return (
    <View style={[styles.macroBox, { backgroundColor: `${color}${isDark ? '1E' : '12'}` }]}>
      <Text style={{ color, fontSize: 11, fontWeight: '800' }}>{label}</Text>
      <Text numberOfLines={1} style={{ color: colors.text, fontSize: 12.5, fontWeight: '800', marginTop: 2 }}>
        {Math.round(current)}/{target}g
      </Text>
      <View style={[styles.miniTrack, { backgroundColor: `${color}33` }]}>
        <View style={[styles.miniFill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
    gap: 10,
  },
  kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.9 },
  headerTitle: { fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 38,
    paddingHorizontal: 13,
    borderRadius: 19,
  },
  content: { padding: 16, gap: 12, paddingBottom: 112 },
  chipRow: { gap: 8 },
  qChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  energyBig: { fontSize: 24, fontWeight: '900', marginTop: 2 },
  macroBarRow: { flexDirection: 'row', gap: 6 },
  macroBox: { flex: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 8 },
  miniTrack: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 6 },
  miniFill: { height: '100%', borderRadius: 2 },
  cardTitle: { fontSize: 15.5, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowIcon: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  waterIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  waterPercent: { fontSize: 13, fontWeight: '800' },
  waterTrack: { height: 9, borderRadius: 5, overflow: 'hidden' },
  waterSegments: { flexDirection: 'row', gap: 5 },
  waterSegment: { flex: 1, height: 4, borderRadius: 2 },
  waterActions: { flexDirection: 'row', gap: 8 },
  waterAction: { flex: 1, minHeight: 44, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  track: { height: 7, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  suppGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  suppTile: { width: '48.2%', borderRadius: 12, borderWidth: 1, padding: 10, gap: 3 },
  slotCal: { fontSize: 13, fontWeight: '700' },
  emptySlot: { marginTop: 10 },
  emptyText: { fontSize: 13, fontWeight: '700' },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  entryInfo: { flex: 1 },
  entryName: { fontSize: 14, fontWeight: '700' },
  entryMeta: { fontSize: 11.5, marginTop: 2 },
});

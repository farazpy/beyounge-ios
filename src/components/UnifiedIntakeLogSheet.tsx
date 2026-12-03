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
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/ThemeContext';
import { useFitness } from '../state/FitnessContext';
import { useToast } from '../state/ToastContext';
import { LiveApi } from '../services/apiClient';
import { FoodItem } from '../types/models';
import { Palette, SemanticMetrics } from '../theme/colors';
import { PrimaryButton } from './PrimaryButton';
import { withReadTimeout } from '../utils/withReadTimeout';
import { clearPendingRequestId, getPendingRequestId, PendingRequest } from '../utils/requestId';

export type IntakeTab = 'water' | 'food' | 'protein' | 'steps';

const WATER_PRESETS = [250, 500, 750, 1000];
const PROTEIN_PRESETS = [
  { name: 'Whey Protein Scoop', protein: 24, calories: 120 },
  { name: 'Grilled Chicken (150g)', protein: 42, calories: 240 },
  { name: '3 Boiled Eggs', protein: 18, calories: 210 },
  { name: 'Greek Yogurt Bowl', protein: 20, calories: 150 },
];

/**
 * Unified 4-tab quick intake sheet (mirrors UnifiedIntakeLogSheet.kt).
 */
export function UnifiedIntakeLogSheet({
  visible,
  initialTab = 'food',
  onClose,
}: {
  visible: boolean;
  initialTab?: IntakeTab;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { logNutrition, logManualSteps } = useFitness();
  const { showToast } = useToast();

  const [tab, setTab] = useState<IntakeTab>(initialTab);
  const [waterCustom, setWaterCustom] = useState('350');
  const [foodQuery, setFoodQuery] = useState('');
  const [foodResults, setFoodResults] = useState<FoodItem[]>([]);
  const [resultQuery, setResultQuery] = useState('');
  const [foodErrorQuery, setFoodErrorQuery] = useState<string | null>(null);
  const [foodAttempt, setFoodAttempt] = useState(0);
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [stepsInput, setStepsInput] = useState('2500');
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const pendingLogRequest = useRef<PendingRequest | null>(null);

  useEffect(() => {
    if (visible) setTab(initialTab);
  }, [visible, initialTab]);

  useEffect(() => {
    if (!visible || tab !== 'food') return;
    let active = true;
    const query = foodQuery.trim();
    const handle = setTimeout(async () => {
      try {
        const list = await withReadTimeout(LiveApi.searchFoods(query));
        if (active) { setFoodResults(list); setResultQuery(query); setFoodErrorQuery(null); }
      } catch {
        if (active) setFoodErrorQuery(query);
      }
    }, 280);
    return () => { active = false; clearTimeout(handle); };
  }, [foodQuery, tab, visible, foodAttempt]);

  const handleSelectFood = (item: FoodItem) => {
    setFoodQuery(item.name);
    setCalories(String(item.calories || 0));
    setProtein(String(item.protein || 0));
    setCarbs(String(item.carbohydrates || 0));
    setFat(String(item.fat || 0));
  };

  const handleLogWater = async (ml: number) => {
    if (savePending.current) return;
    if (!Number.isFinite(ml) || ml <= 0) { showToast('Enter a valid water amount.', 'error'); return; }
    savePending.current = true;
    setSaving(true);
    const log = { type: 'water' as const, name: `Water (${ml} ml)`, amountMl: ml };
    const requestId = getPendingRequestId(pendingLogRequest, JSON.stringify(log));
    try {
      await logNutrition(log, requestId);
      clearPendingRequestId(pendingLogRequest, requestId);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      showToast(`+${ml} ml water logged`, 'water');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log water', 'error');
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  };

  const handleLogFood = async () => {
    if (savePending.current) return;
    const kcal = Number(calories) || 0;
    if (!foodQuery.trim() || kcal <= 0) {
      showToast('Enter food name and calories.', 'error');
      return;
    }
    const macros = [protein, carbs, fat].map((value) => value.trim() === '' ? 0 : Number(value));
    if (!Number.isFinite(kcal) || macros.some((value) => !Number.isFinite(value) || value < 0)) {
      showToast('Enter valid, non-negative nutrition values.', 'error');
      return;
    }
    savePending.current = true;
    setSaving(true);
    const log = {
      type: 'food' as const,
      name: foodQuery.trim(),
      calories: kcal,
      protein: macros[0],
      carbohydrates: macros[1],
      fat: macros[2],
    };
    const requestId = getPendingRequestId(pendingLogRequest, JSON.stringify(log));
    try {
      await logNutrition(log, requestId);
      clearPendingRequestId(pendingLogRequest, requestId);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast(`${foodQuery.trim()} logged (${kcal} kcal)`, 'nutrition');
      setFoodQuery('');
      setCalories('');
      setProtein('');
      setCarbs('');
      setFat('');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log meal', 'error');
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  };

  const handleLogProteinPreset = async (item: (typeof PROTEIN_PRESETS)[number]) => {
    if (savePending.current) return;
    savePending.current = true;
    setSaving(true);
    const log = { type: 'food' as const, name: item.name, calories: item.calories, protein: item.protein };
    const requestId = getPendingRequestId(pendingLogRequest, JSON.stringify(log));
    try {
      await logNutrition(log, requestId);
      clearPendingRequestId(pendingLogRequest, requestId);
      showToast(`+${item.protein}g protein logged`, 'nutrition');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log protein', 'error');
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  };

  const handleLogSteps = async () => {
    if (savePending.current) return;
    const stepsVal = Number(stepsInput);
    if (!Number.isSafeInteger(stepsVal) || stepsVal <= 0) {
      showToast('Enter valid steps count.', 'error');
      return;
    }
    savePending.current = true;
    setSaving(true);
    try {
      await logManualSteps(stepsVal);
      showToast(`Synced ${stepsVal.toLocaleString()} steps`, 'workout');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log steps', 'error');
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Quick Intake Log</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.tabRow}>
            {(['water', 'food', 'protein', 'steps'] as IntakeTab[]).map((t) => {
              const active = tab === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => setTab(t)}
                  style={[
                    styles.tabBtn,
                    {
                      backgroundColor: active ? Palette.primary : colors.fill,
                      borderColor: active ? Palette.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? '#FFFFFF' : colors.textSecondary,
                      fontSize: 12,
                      fontWeight: '700',
                      textTransform: 'capitalize',
                    }}
                  >
                    {t}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {tab === 'water' && (
              <View style={styles.section}>
                <Text style={[styles.sub, { color: colors.textSecondary }]}>
                  Tap a quick glass or enter a custom ml amount.
                </Text>
                <View style={styles.presetGrid}>
                  {WATER_PRESETS.map((ml) => (
                    <Pressable
                      key={ml}
                      onPress={() => handleLogWater(ml)}
                      style={[
                        styles.presetCard,
                        { backgroundColor: colors.fill, borderColor: colors.border },
                      ]}
                    >
                      <Ionicons name="water" size={20} color={SemanticMetrics.water} />
                      <Text style={[styles.presetLabel, { color: colors.text }]}>+{ml} ml</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={waterCustom}
                  onChangeText={setWaterCustom}
                  keyboardType="numeric"
                  placeholder="Custom ml"
                  placeholderTextColor={colors.textTertiary}
                  style={[
                    styles.input,
                    { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                  ]}
                />
                <PrimaryButton
                  title="Log Custom Water"
                  onPress={() => handleLogWater(Number(waterCustom) || 0)}
                  loading={saving}
                />
              </View>
            )}

            {tab === 'food' && (
              <View style={styles.section}>
                <TextInput
                  value={foodQuery}
                  onChangeText={setFoodQuery}
                  placeholder="Search MySQL foods or enter meal name..."
                  placeholderTextColor={colors.textTertiary}
                  style={[
                    styles.input,
                    { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                  ]}
                />

                {foodErrorQuery === foodQuery.trim() && <Pressable accessibilityRole="button" onPress={() => { setFoodErrorQuery(null); setFoodAttempt((value) => value + 1); }}><Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary, paddingVertical: 8 }}>Food search unavailable. Tap to retry or enter a meal manually.</Text></Pressable>}
                {resultQuery === foodQuery.trim() && foodErrorQuery !== foodQuery.trim() && foodResults.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.suggestRow}
                  >
                    {foodResults.slice(0, 8).map((item) => (
                      <Pressable
                        key={item.name}
                        onPress={() => handleSelectFood(item)}
                        style={[
                          styles.suggestChip,
                          { backgroundColor: colors.primaryContainer, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.suggestName, { color: colors.text }]}>
                          {item.name}
                        </Text>
                        <Text style={[styles.suggestMeta, { color: colors.textSecondary }]}>
                          {item.calories} kcal • {item.protein}g P
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}

                <View style={styles.twoCol}>
                  <TextInput
                    value={calories}
                    onChangeText={setCalories}
                    keyboardType="numeric"
                    placeholder="Calories"
                    placeholderTextColor={colors.textTertiary}
                    style={[
                      styles.input,
                      styles.col,
                      { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                    ]}
                  />
                  <TextInput
                    value={protein}
                    onChangeText={setProtein}
                    keyboardType="numeric"
                    placeholder="Protein (g)"
                    placeholderTextColor={colors.textTertiary}
                    style={[
                      styles.input,
                      styles.col,
                      { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                    ]}
                  />
                </View>

                <View style={styles.twoCol}>
                  <TextInput
                    value={carbs}
                    onChangeText={setCarbs}
                    keyboardType="numeric"
                    placeholder="Carbs (g)"
                    placeholderTextColor={colors.textTertiary}
                    style={[
                      styles.input,
                      styles.col,
                      { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                    ]}
                  />
                  <TextInput
                    value={fat}
                    onChangeText={setFat}
                    keyboardType="numeric"
                    placeholder="Fat (g)"
                    placeholderTextColor={colors.textTertiary}
                    style={[
                      styles.input,
                      styles.col,
                      { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                    ]}
                  />
                </View>

                <PrimaryButton
                  title="Log Meal"
                  onPress={handleLogFood}
                  loading={saving}
                />
              </View>
            )}

            {tab === 'protein' && (
              <View style={styles.section}>
                {PROTEIN_PRESETS.map((item) => (
                  <Pressable
                    key={item.name}
                    onPress={() => handleLogProteinPreset(item)}
                    style={[
                      styles.proteinRow,
                      { backgroundColor: colors.fill, borderColor: colors.border },
                    ]}
                  >
                    <View>
                      <Text style={[styles.presetLabel, { color: colors.text }]}>{item.name}</Text>
                      <Text style={[styles.suggestMeta, { color: colors.textSecondary }]}>
                        {item.protein}g protein • {item.calories} kcal
                      </Text>
                    </View>
                    <Ionicons name="add-circle" size={24} color={SemanticMetrics.protein} />
                  </Pressable>
                ))}
              </View>
            )}

            {tab === 'steps' && (
              <View style={styles.section}>
                <Text style={[styles.sub, { color: colors.textSecondary }]}>
                  Sync manual steps to your daily MySQL summary.
                </Text>
                <TextInput
                  value={stepsInput}
                  onChangeText={setStepsInput}
                  keyboardType="numeric"
                  placeholder="Steps count"
                  placeholderTextColor={colors.textTertiary}
                  style={[
                    styles.input,
                    { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                  ]}
                />
                <PrimaryButton title="Sync Steps" onPress={handleLogSteps} loading={saving} />
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    maxHeight: '86%',
    padding: 20,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 20, fontWeight: '800' },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  tabBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { gap: 12, paddingBottom: 16 },
  sub: { fontSize: 13 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  presetCard: {
    width: '48%',
    flexGrow: 1,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    gap: 6,
  },
  presetLabel: { fontSize: 14, fontWeight: '700' },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  suggestRow: { marginVertical: 2 },
  suggestChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    marginRight: 8,
  },
  suggestName: { fontSize: 13, fontWeight: '700' },
  suggestMeta: { fontSize: 11, marginTop: 2 },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  proteinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
});

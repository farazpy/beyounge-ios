import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../state/AuthContext';
import { useToast } from '../state/ToastContext';
import { Palette, SemanticMetrics } from '../theme/colors';
import { PrimaryButton } from './PrimaryButton';
import { requestGoalReminderPermission, syncGoalReminders } from '../services/goalReminders';

const INTERVAL_OPTIONS = [
  { label: 'Off', value: 0 },
  { label: '1h', value: 1 },
  { label: '2h', value: 2 },
  { label: '4h', value: 4 },
];

export function GoalReminderCenterSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { profile, updateUserProfile } = useAuth();
  const { showToast } = useToast();

  const [waterTarget, setWaterTarget] = useState('2500');
  const [calTarget, setCalTarget] = useState('2000');
  const [stepsTarget, setStepsTarget] = useState('10000');
  const [proteinTarget, setProteinTarget] = useState('150');
  const [waterInterval, setWaterInterval] = useState(0);
  const [calInterval, setCalInterval] = useState(0);
  const [stepsInterval, setStepsInterval] = useState(0);
  const [proteinInterval, setProteinInterval] = useState(0);
  const [dndSleep, setDndSleep] = useState(true);
  const [voiceReminders, setVoiceReminders] = useState(true);
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const initializedUid = useRef<string | null>(null);

  useEffect(() => {
    if (!visible) { initializedUid.current = null; return; }
    if (!profile || initializedUid.current === profile.uid) return;
    initializedUid.current = profile.uid;
    setWaterTarget(String(profile.dailyWaterTarget || 2500));
    setCalTarget(String(profile.dailyCaloriesTarget || 2000));
    setStepsTarget(String(profile.dailyStepsTarget || 10000));
    setProteinTarget(String(profile.dailyProteinTarget || 150));
    setWaterInterval(profile.waterReminderInterval || 0);
    setCalInterval(profile.caloriesReminderInterval || 0);
    setStepsInterval(profile.stepsReminderInterval || 0);
    setProteinInterval(profile.proteinReminderInterval || 0);
    setDndSleep(profile.doNotDisturbSleep);
    setVoiceReminders(profile.voiceRemindersEnabled);
  }, [profile, visible]);

  const handleSave = async () => {
    if (savePending.current) return;
    const values = [waterTarget, calTarget, stepsTarget, proteinTarget].map(Number);
    const minimums = [500, 800, 1000, 20];
    if (values.some((value, index) => !Number.isSafeInteger(value) || value < minimums[index])) {
      showToast('Enter whole-number goals of at least 500 ml, 800 kcal, 1,000 steps and 20 g protein.', 'error');
      return;
    }
    savePending.current = true;
    setSaving(true);
    try {
      const savedProfile = await updateUserProfile({
        dailyWaterTarget: values[0],
        dailyCaloriesTarget: values[1],
        dailyStepsTarget: values[2],
        dailyProteinTarget: values[3],
        waterReminderInterval: waterInterval,
        caloriesReminderInterval: calInterval,
        stepsReminderInterval: stepsInterval,
        proteinReminderInterval: proteinInterval,
        doNotDisturbSleep: dndSleep,
        voiceRemindersEnabled: voiceReminders,
      });
      try {
        const wantsReminders = voiceReminders && [waterInterval, calInterval, stepsInterval, proteinInterval].some((interval) => [1, 2, 4].includes(interval));
        const permissionGranted = wantsReminders ? await requestGoalReminderPermission() : true;
        const reminderResult = await syncGoalReminders(savedProfile);
        if (!permissionGranted || reminderResult.needsPermission) {
          showToast('Goals saved. Allow notifications in iPhone Settings to receive reminders.', 'info', true);
        } else if (reminderResult.scheduled > 0) {
          showToast('Goals saved. Local reminders are scheduled.', 'success');
        } else {
          showToast('Goals saved.', 'success');
        }
      } catch {
        showToast('Goals saved, but reminders could not be updated. Tap Save Targets to try again.', 'info', true);
      }
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save goals', 'error');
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
            <Text style={[styles.title, { color: colors.text }]}>Goals & Reminders</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <Text style={{ color: colors.textSecondary }}>Local notifications repeat at your selected intervals. Delivery follows your iPhone notification settings; spoken reminders are not available while the app is closed.</Text>
            <GoalBlock
              label="Water Target (ml)"
              value={waterTarget}
              onChange={setWaterTarget}
              interval={waterInterval}
              onChangeInterval={setWaterInterval}
              accent={SemanticMetrics.water}
            />
            <GoalBlock
              label="Calories Target (kcal)"
              value={calTarget}
              onChange={setCalTarget}
              interval={calInterval}
              onChangeInterval={setCalInterval}
              accent={SemanticMetrics.warm}
            />
            <GoalBlock
              label="Protein Target (g)"
              value={proteinTarget}
              onChange={setProteinTarget}
              interval={proteinInterval}
              onChangeInterval={setProteinInterval}
              accent={SemanticMetrics.protein}
            />
            <GoalBlock
              label="Steps Target"
              value={stepsTarget}
              onChange={setStepsTarget}
              interval={stepsInterval}
              onChangeInterval={setStepsInterval}
              accent={SemanticMetrics.steps}
            />

            <View style={[styles.toggleRow, { borderColor: colors.border }]}>
              <View style={styles.flex}>
                <Text style={[styles.toggleTitle, { color: colors.text }]}>
                  Do Not Disturb (Sleep)
                </Text>
                <Text style={[styles.toggleSub, { color: colors.textSecondary }]}>
                  Suppress spoken alerts overnight (10 PM–7 AM). Notifications still follow iPhone settings.
                </Text>
              </View>
              <Switch
                value={dndSleep}
                onValueChange={setDndSleep}
                trackColor={{ false: colors.fill, true: Palette.primary }}
              />
            </View>

            <View style={[styles.toggleRow, { borderColor: colors.border }]}>
              <View style={styles.flex}>
                <Text style={[styles.toggleTitle, { color: colors.text }]}>
                  Voice Coaching Cues
                </Text>
                <Text style={[styles.toggleSub, { color: colors.textSecondary }]}>
                  Speak countdowns & encouragement during active workouts
                </Text>
              </View>
              <Switch
                value={voiceReminders}
                onValueChange={setVoiceReminders}
                trackColor={{ false: colors.fill, true: Palette.primary }}
              />
            </View>

            <PrimaryButton
              title="Save Targets"
              onPress={() => {
                handleSave().catch(() => {});
              }}
              loading={saving}
              style={{ marginTop: 10 }}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function GoalBlock({
  label,
  value,
  onChange,
  interval,
  onChangeInterval,
  accent,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  interval: number;
  onChangeInterval: (v: number) => void;
  accent: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.block, { backgroundColor: colors.fill, borderColor: colors.border }]}>
      <Text style={[styles.blockLabel, { color: colors.text }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="numeric"
        style={[
          styles.input,
          { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      />
      <View style={styles.intRow}>
        <Text style={[styles.intCaption, { color: colors.textSecondary }]}>Reminder:</Text>
        {INTERVAL_OPTIONS.map((opt) => {
          const active = interval === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => onChangeInterval(opt.value)}
              style={[
                styles.intPill,
                {
                  backgroundColor: active ? accent : colors.surface,
                  borderColor: active ? accent : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? '#FFFFFF' : colors.textSecondary,
                  fontSize: 11,
                  fontWeight: '700',
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    maxHeight: '88%',
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 20, fontWeight: '800' },
  body: { gap: 12, paddingBottom: 20 },
  block: { padding: 12, borderRadius: 14, borderWidth: 1, gap: 8 },
  blockLabel: { fontSize: 13, fontWeight: '700' },
  input: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  intRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  intCaption: { fontSize: 12, marginRight: 4 },
  intPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  flex: { flex: 1 },
  toggleTitle: { fontSize: 14, fontWeight: '700' },
  toggleSub: { fontSize: 12 },
});

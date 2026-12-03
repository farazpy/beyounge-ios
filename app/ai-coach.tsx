import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import * as Calendar from 'expo-calendar/legacy';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/theme/ThemeContext';
import { useToast } from '../src/state/ToastContext';
import { LiveApi } from '../src/services/apiClient';
import { cancelCoachNotification, scheduleDailyCoachNotification } from '../src/services/notifications';
import { useAuth } from '../src/state/AuthContext';
import {
  AiCheckinItem,
  AiCoachProfile,
  AiReminderItem,
  AiScheduleItem,
} from '../src/types/models';
import { Palette } from '../src/theme/colors';
import { GlassCard } from '../src/components/GlassCard';
import { PrimaryButton } from '../src/components/PrimaryButton';
import { DumbbellLoadingIndicator } from '../src/components/DumbbellLoadingIndicator';
import { withReadTimeout } from '../src/utils/withReadTimeout';

type HubTab = 'CHAT' | 'SUMMARY' | 'SCHEDULE' | 'CHECKIN' | 'REMINDERS';

const COACH_PERSONAS = [
  'Motivational & Analytical',
  'Strict Strength Coach',
  'Zen Longevity Guide',
];
const QUICK_POWERS = [
  { label: '7-Day Split', prompt: 'Build me a 45-minute 4-day training split for my goal.' },
  { label: 'Macro Adjust', prompt: 'Should I adjust my protein or calories based on my progress?' },
  { label: 'Recovery Plan', prompt: 'Give me an active recovery mobility routine for today.' },
];

export default function AiCoachHubScreen() {
  const { user } = useAuth();
  return <AiCoachHubContent key={user?.uid || 'signed-out'} />;
}

function AiCoachHubContent() {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { user } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [hubLoaded, setHubLoaded] = useState(false);
  const [hubError, setHubError] = useState(false);
  const hubRequest = useRef(0);
  const [tab, setTab] = useState<HubTab>('CHAT');
  const [coachProfile, setCoachProfile] = useState<AiCoachProfile | null>(null);
  const [schedule, setSchedule] = useState<AiScheduleItem[]>([]);
  const [reminders, setReminders] = useState<AiReminderItem[]>([]);
  const [checkins, setCheckins] = useState<AiCheckinItem[]>([]);
  const [summaryText, setSummaryText] = useState('');
  const [messages, setMessages] = useState<
    Array<{ id: string; role: 'user' | 'assistant'; content: string }>
  >([]);

  // Enrollment Wizard State
  const [wizardStep, setWizardStep] = useState(1);
  const [coachName, setCoachName] = useState('Nova');
  const [coachPersona, setCoachPersona] = useState(COACH_PERSONAS[0]);
  const [primaryGoal, setPrimaryGoal] = useState('Lean Muscle & Strength');
  const [env, setEnv] = useState('Commercial Gym');
  const [duration, setDuration] = useState('45');

  // Interactive Form States
  const [prompt, setPrompt] = useState('');
  const [asking, setAsking] = useState(false);
  const askPending = useRef(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [energy, setEnergy] = useState(8);
  const [soreness, setSoreness] = useState(3);
  const [mood, setMood] = useState('Focused');
  const [checkinNote, setCheckinNote] = useState('');
  const [newSchedTitle, setNewSchedTitle] = useState('');
  const [newRemTitle, setNewRemTitle] = useState('');
  const [newRemHour, setNewRemHour] = useState('9');
  const pendingActions = useRef(new Set<string>());
  const [busyActions, setBusyActions] = useState<Set<string>>(new Set());

  const beginAction = (name: string) => {
    if (pendingActions.current.has(name)) return false;
    pendingActions.current.add(name);
    setBusyActions(new Set(pendingActions.current));
    return true;
  };
  const endAction = (name: string) => {
    pendingActions.current.delete(name);
    setBusyActions(new Set(pendingActions.current));
  };

  const loadHub = useCallback(async (includeMessages = true) => {
    const current = ++hubRequest.current;
    try {
      const hub = await withReadTimeout(LiveApi.getAiCoachHub());
      if (current !== hubRequest.current) return;
      setHubLoaded(true);
      setHubError(false);
      setCoachProfile(hub.coachProfile);
      setSchedule(hub.schedule);
      setReminders(hub.reminders);
      setCheckins(hub.checkins);
      setSummaryText(hub.summary?.summaryText || '');
      if (includeMessages && hub.messages.length > 0) {
        setMessages(
          hub.messages.map((m) => ({
            id: m.id,
            role: m.sender === 'assistant' ? 'assistant' : 'user',
            content: m.messageText,
          }))
        );
      } else if (includeMessages) {
        setMessages([
          {
            id: 'welcome',
            role: 'assistant',
            content:
              'Hi! I am your Beyounge AI Coach. Ask me for workout adjustments, macro guidance, or use the tabs above for scheduling & check-ins.',
          },
        ]);
      }
    } catch {
      if (current === hubRequest.current) setHubError(true);
    } finally {
      if (current === hubRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHub();
    return () => {
      hubRequest.current += 1;
      Speech.stop();
    };
  }, [loadHub]);

  const speakMessage = (id: string, text: string) => {
    if (speakingId === id) {
      Speech.stop();
      setSpeakingId(null);
      return;
    }
    Speech.stop();
    setSpeakingId(id);
    Speech.speak(text, {
      rate: 0.96,
      onDone: () => setSpeakingId(null),
      onStopped: () => setSpeakingId(null),
    });
  };

  const askCoach = async (customPrompt?: string) => {
    const text = (customPrompt ?? prompt).trim();
    if (!text || askPending.current) return;
    askPending.current = true;
    const userMsg = { id: String(Date.now()), role: 'user' as const, content: text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!customPrompt) setPrompt('');
    setTab('CHAT');
    setAsking(true);

    try {
      const reply = await LiveApi.askAiCoach(
        text,
        messages.map((m) => ({ role: m.role, content: m.content }))
      );
      setMessages((prev) => [
        ...prev,
        { id: String(Date.now() + 1), role: 'assistant', content: reply },
      ]);
    } catch (err) {
      setMessages((current) => current.filter((message) => message.id !== userMsg.id));
      if (!customPrompt) setPrompt((current) => current || text);
      showToast(err instanceof Error ? err.message : 'AI Coach unavailable', 'error', true);
    } finally {
      askPending.current = false;
      setAsking(false);
    }
  };

  const completeEnrollment = async () => {
    const minutes = Number(duration);
    if (!duration.trim() || !Number.isFinite(minutes) || minutes <= 0) {
      showToast('Enter a valid session duration.', 'error');
      return;
    }
    if (!beginAction('enroll')) return;
    try {
      const saved = await LiveApi.saveAiCoachProfile({
        coachName: coachName.trim() || 'Nova',
        coachPersona,
        primaryGoal: primaryGoal.trim(),
        workoutEnvironment: env,
        sessionDurationMinutes: minutes,
      });
      setCoachProfile(saved);
      showToast('AI Coach activated!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Enrollment failed', 'error');
    } finally {
      endAction('enroll');
    }
  };

  const handleAddSchedule = async () => {
    if (!newSchedTitle.trim()) { showToast('Enter a schedule title.', 'error'); return; }
    const minutes = Number(duration);
    if (!duration.trim() || !Number.isFinite(minutes) || minutes <= 0) { showToast('Enter a valid session duration.', 'error'); return; }
    if (!beginAction('schedule')) return;
    const title = newSchedTitle;
    try {
      await LiveApi.addAiScheduleItem({
        title: title.trim(),
        durationMinutes: minutes,
        dayLabel: 'Tomorrow',
        scheduledTimeMs: Date.now() + 86400000,
      });
      setNewSchedTitle((current) => current === title ? '' : current);
      await loadHub(false);
      showToast('Added to AI Coach schedule.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to schedule', 'error');
    } finally {
      endAction('schedule');
    }
  };

  const handleSyncToAppleCalendar = async (item: AiScheduleItem) => {
    if (Constants.appOwnership === 'expo') {
      showToast('Calendar sync requires a development or standalone build.', 'info');
      return;
    }
    try {
      const { status } = await Calendar.requestCalendarPermissionsAsync();
      if (status !== 'granted') {
        showToast('Calendar permission required.', 'error');
        return;
      }
      const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const writable = cals.find((c) => c.allowsModifications);
      if (!writable) {
        showToast('No writable iOS calendar found.', 'error');
        return;
      }
      const start = new Date(item.scheduledTimeMs || Date.now() + 3600000);
      const end = new Date(start.getTime() + (item.durationMinutes || 45) * 60000);
      await Calendar.createEventAsync(writable.id, {
        title: `Beyounge: ${item.title}`,
        startDate: start,
        endDate: end,
        notes: item.exercisesSummary || 'Scheduled by Beyounge AI Coach',
      });
      showToast('Synced to Apple Calendar!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Calendar sync failed', 'error');
    }
  };

  const handleAddReminder = async () => {
    if (!newRemTitle.trim()) { showToast('Enter a reminder title.', 'error'); return; }
    const hr = Number(newRemHour);
    if (!newRemHour.trim() || !Number.isInteger(hr) || hr < 0 || hr > 23) { showToast('Enter an hour from 0 to 23.', 'error'); return; }
    if (!beginAction('reminder')) return;
    const title = newRemTitle;
    try {
      const saved = await LiveApi.addAiReminder({
        title: title.trim(),
        hourOfDay: hr,
        minute: 0,
      });
      const identifier = user?.uid && saved.id ? `beyounge-ai-${user.uid}-${saved.id}` : null;
      const notificationScheduled = identifier ? await scheduleDailyCoachNotification(
        'Beyounge AI Coach Reminder',
        title.trim(),
        hr,
        0,
        identifier
      ).catch(() => false) : false;
      setNewRemTitle((current) => current === title ? '' : current);
      await loadHub(false);
      showToast(notificationScheduled ? 'Reminder scheduled!' : 'Reminder saved, but device notifications are unavailable or not permitted.', notificationScheduled ? 'success' : 'info', true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add reminder', 'error');
    } finally {
      endAction('reminder');
    }
  };

  const handleSubmitCheckin = async () => {
    if (!beginAction('checkin')) return;
    const note = checkinNote;
    try {
      const created = await LiveApi.submitAiCheckin({
        energyScore: energy,
        sorenessScore: soreness,
        moodLabel: mood,
        userNote: note.trim(),
      });
      setCheckins((prev) => [created, ...prev]);
      setCheckinNote((current) => current === note ? '' : current);
      showToast('Readiness check-in analyzed!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Check-in failed', 'error');
    } finally {
      endAction('checkin');
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <View style={styles.center}>
          <DumbbellLoadingIndicator label="Loading AI Coach Hub..." />
        </View>
      </SafeAreaView>
    );
  }

  if (!hubLoaded) {
    return <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.center, { padding: 24, gap: 16 }]}>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text, textAlign: 'center' }}>Could not load your AI coach.</Text>
        <PrimaryButton title="Try again" onPress={() => { setLoading(true); void loadHub(); }} />
        <PrimaryButton title="Go back" onPress={() => router.back()} />
      </View>
    </SafeAreaView>;
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          {coachProfile?.coachName ? `${coachProfile.coachName} · AI Coach` : 'AI Coach Hub'}
        </Text>
        <View style={{ width: 28 }} />
      </View>

      {hubError && <Pressable accessibilityRole="button" onPress={() => { void loadHub(false); }} style={{ padding: 12 }}>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not refresh AI coach data. Tap to retry.</Text>
      </Pressable>}

      {!coachProfile?.isEnrolled ? (
        <ScrollView contentContainerStyle={styles.content}>
          <GlassCard style={styles.card}>
            <Text style={[styles.kicker, { color: Palette.purple }]}>
              ENROLLMENT WIZARD ({wizardStep}/3)
            </Text>
            {wizardStep === 1 && (
              <>
                <Text style={[styles.wizardTitle, { color: colors.text }]}>
                  Name & Persona Your AI Coach
                </Text>
                <TextInput
                  value={coachName}
                  onChangeText={setCoachName}
                  placeholder="Coach Name (e.g., Nova)"
                  placeholderTextColor={colors.textTertiary}
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                />
                {COACH_PERSONAS.map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => setCoachPersona(p)}
                    style={[
                      styles.choiceBtn,
                      {
                        borderColor: coachPersona === p ? Palette.purple : colors.border,
                        backgroundColor:
                          coachPersona === p ? Palette.purple + '18' : colors.background,
                      },
                    ]}
                  >
                    <Text style={{ color: colors.text, fontWeight: '700' }}>{p}</Text>
                  </Pressable>
                ))}
                <PrimaryButton title="Next Step" onPress={() => setWizardStep(2)} />
              </>
            )}

            {wizardStep === 2 && (
              <>
                <Text style={[styles.wizardTitle, { color: colors.text }]}>
                  Training Environment & Goal
                </Text>
                <TextInput
                  value={primaryGoal}
                  onChangeText={setPrimaryGoal}
                  placeholder="Primary Goal"
                  placeholderTextColor={colors.textTertiary}
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                />
                {['Commercial Gym', 'Home Dumbbells', 'Bodyweight / Minimal'].map((e) => (
                  <Pressable
                    key={e}
                    onPress={() => setEnv(e)}
                    style={[
                      styles.choiceBtn,
                      {
                        borderColor: env === e ? Palette.purple : colors.border,
                        backgroundColor: env === e ? Palette.purple + '18' : colors.background,
                      },
                    ]}
                  >
                    <Text style={{ color: colors.text, fontWeight: '700' }}>{e}</Text>
                  </Pressable>
                ))}
                <View style={styles.rowBtns}>
                  <PrimaryButton title="Back" onPress={() => setWizardStep(1)} style={{ flex: 1 }} />
                  <PrimaryButton title="Next" onPress={() => setWizardStep(3)} style={{ flex: 1 }} />
                </View>
              </>
            )}

            {wizardStep === 3 && (
              <>
                <Text style={[styles.wizardTitle, { color: colors.text }]}>
                  Preferred Session Length (min)
                </Text>
                <TextInput
                  value={duration}
                  onChangeText={setDuration}
                  keyboardType="number-pad"
                  placeholder="45"
                  placeholderTextColor={colors.textTertiary}
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                />
                <View style={styles.rowBtns}>
                  <PrimaryButton title="Back" onPress={() => setWizardStep(2)} style={{ flex: 1 }} />
                  <PrimaryButton title="Activate Coach" onPress={completeEnrollment} loading={busyActions.has('enroll')} style={{ flex: 1 }} />
                </View>
              </>
            )}
          </GlassCard>
        </ScrollView>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Sub-navigation tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabScroll}
            contentContainerStyle={styles.tabBar}
          >
            {(['CHAT', 'SUMMARY', 'SCHEDULE', 'CHECKIN', 'REMINDERS'] as HubTab[]).map((t) => (
              <Pressable
                key={t}
                onPress={() => setTab(t)}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: tab === t ? Palette.purple : colors.surface,
                    borderColor: tab === t ? Palette.purple : colors.border,
                  },
                ]}
              >
                <Text style={{ color: tab === t ? '#FFF' : colors.text, fontWeight: '700', fontSize: 12 }}>
                  {t}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {tab === 'CHAT' && (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {QUICK_POWERS.map((q) => (
                    <Pressable
                      key={q.label}
                      onPress={() => askCoach(q.prompt)}
                      style={[styles.powerPill, { borderColor: Palette.purple }]}
                    >
                      <Ionicons name="sparkles" size={13} color={Palette.purple} />
                      <Text style={{ color: Palette.purple, fontWeight: '700', fontSize: 12 }}>
                        {q.label}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                {messages.map((msg) => (
                  <GlassCard
                    key={msg.id}
                    style={[
                      styles.msgCard,
                      msg.role === 'user' && { borderColor: Palette.purple },
                    ]}
                  >
                    <View style={styles.msgHeader}>
                      <Text style={[styles.msgRole, { color: colors.text }]}>
                        {msg.role === 'assistant' ? coachProfile.coachName || 'Beyounge AI' : 'You'}
                      </Text>
                      {msg.role === 'assistant' && (
                        <Pressable onPress={() => speakMessage(msg.id, msg.content)}>
                          <Ionicons
                            name={speakingId === msg.id ? 'stop-circle' : 'volume-high-outline'}
                            size={18}
                            color={Palette.purple}
                          />
                        </Pressable>
                      )}
                    </View>
                    <Text style={[styles.msgBody, { color: colors.textSecondary }]}>
                      {msg.content}
                    </Text>
                  </GlassCard>
                ))}
              </>
            )}

            {tab === 'SUMMARY' && (
              <GlassCard style={styles.card}>
                <Text style={[styles.wizardTitle, { color: colors.text }]}>
                  Live Athlete Intelligence Summary
                </Text>
                <Text style={[styles.msgBody, { color: colors.textSecondary }]}>
                  {summaryText || 'Generate an AI summary tailored to your recent MySQL workouts and nutrition targets.'}
                </Text>
                <PrimaryButton
                  title="Generate Fresh AI Summary"
                  loading={busyActions.has('summary')}
                  onPress={async () => {
                    if (!beginAction('summary')) return;
                    try {
                      const s = await LiveApi.refreshAiSummary();
                      setSummaryText(s.summaryText);
                      showToast('AI summary updated.', 'success');
                    } catch {
                      showToast('Could not update AI summary. Please try again.', 'error');
                    } finally {
                      endAction('summary');
                    }
                  }}
                />
              </GlassCard>
            )}

            {tab === 'SCHEDULE' && (
              <>
                <GlassCard style={styles.card}>
                  <Text style={[styles.wizardTitle, { color: colors.text }]}>
                    Schedule Training Session
                  </Text>
                  <TextInput
                    value={newSchedTitle}
                    onChangeText={setNewSchedTitle}
                    placeholder="e.g., Upper Hypertrophy + Core"
                    placeholderTextColor={colors.textTertiary}
                    style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  />
                  <PrimaryButton title="Add to Plan" onPress={handleAddSchedule} loading={busyActions.has('schedule')} />
                </GlassCard>

                {schedule.map((item) => (
                  <GlassCard key={item.id} style={styles.rowCard}>
                    <Pressable
                      onPress={async () => {
                        const key = `schedule:${item.id}`;
                        if (!beginAction(key)) return;
                        try {
                          await LiveApi.toggleAiScheduleItem(item.id, !item.isCompleted);
                          setSchedule((previous) => previous.map((entry) => entry.id === item.id ? { ...entry, isCompleted: !item.isCompleted } : entry));
                          await loadHub(false);
                        } catch {
                          showToast('Could not update the schedule item.', 'error');
                        } finally {
                          endAction(key);
                        }
                      }}
                      disabled={busyActions.has(`schedule:${item.id}`)}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.isCompleted ? 'Mark incomplete' : 'Mark complete'}: ${item.title}`}
                      accessibilityState={{ disabled: busyActions.has(`schedule:${item.id}`) }}
                    >
                      <Ionicons
                        name={item.isCompleted ? 'checkbox' : 'square-outline'}
                        size={24}
                        color={Palette.purple}
                      />
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>{item.title}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                        {item.dayLabel} · {item.durationMinutes} min
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => handleSyncToAppleCalendar(item)}
                      style={[styles.calBtn, { borderColor: colors.border }]}
                    >
                      <Ionicons name="calendar-outline" size={16} color={Palette.purple} />
                    </Pressable>
                  </GlassCard>
                ))}
              </>
            )}

            {tab === 'CHECKIN' && (
              <>
                <GlassCard style={styles.card}>
                  <Text style={[styles.wizardTitle, { color: colors.text }]}>
                    Daily Readiness Check-In
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                    Energy: {energy}/10 · Soreness: {soreness}/10
                  </Text>
                  <View style={styles.rowBtns}>
                    <Pressable
                      onPress={() => setEnergy((v) => (v >= 10 ? 1 : v + 1))}
                      style={[styles.choiceBtn, { borderColor: colors.border, flex: 1 }]}
                    >
                      <Text style={{ color: colors.text, textAlign: 'center', fontWeight: '700' }}>
                        Energy +1 ({energy})
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setSoreness((v) => (v >= 10 ? 1 : v + 1))}
                      style={[styles.choiceBtn, { borderColor: colors.border, flex: 1 }]}
                    >
                      <Text style={{ color: colors.text, textAlign: 'center', fontWeight: '700' }}>
                        Soreness +1 ({soreness})
                      </Text>
                    </Pressable>
                  </View>
                  <TextInput
                    value={checkinNote}
                    onChangeText={setCheckinNote}
                    placeholder="Sleep, stress, or tight muscles?"
                    placeholderTextColor={colors.textTertiary}
                    style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  />
                  <PrimaryButton title="Analyze Readiness" onPress={handleSubmitCheckin} loading={busyActions.has('checkin')} />
                </GlassCard>

                {checkins.map((c) => (
                  <GlassCard key={c.id} style={styles.card}>
                    <Text style={{ color: Palette.purple, fontWeight: '800', fontSize: 12 }}>
                      Energy {c.energyScore}/10 · Soreness {c.sorenessScore}/10 · {c.moodLabel}
                    </Text>
                    <Text style={{ color: colors.text, fontSize: 13, lineHeight: 19 }}>
                      {c.coachFeedback}
                    </Text>
                  </GlassCard>
                ))}
              </>
            )}

            {tab === 'REMINDERS' && (
              <>
                <GlassCard style={styles.card}>
                  <Text style={[styles.wizardTitle, { color: colors.text }]}>
                    Smart AI Coach Reminders
                  </Text>
                  <TextInput
                    value={newRemTitle}
                    onChangeText={setNewRemTitle}
                    placeholder="e.g., Post-workout creatine & 500ml water"
                    placeholderTextColor={colors.textTertiary}
                    style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  />
                  <TextInput
                    value={newRemHour}
                    onChangeText={setNewRemHour}
                    keyboardType="number-pad"
                    placeholder="Hour (0-23)"
                    placeholderTextColor={colors.textTertiary}
                    style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  />
                  <PrimaryButton title="Create Daily Reminder" onPress={handleAddReminder} loading={busyActions.has('reminder')} />
                </GlassCard>

                {reminders.map((r) => (
                  <GlassCard key={r.id} style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>{r.title}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                        Daily at {String(r.hourOfDay).padStart(2, '0')}:
                        {String(r.minute).padStart(2, '0')}
                      </Text>
                    </View>
                    <Switch
                      value={Boolean(r.isEnabled)}
                      disabled={busyActions.has(`reminder:${r.id}`)}
                      onValueChange={async (val) => {
                        const key = `reminder:${r.id}`;
                        if (!beginAction(key)) return;
                        try {
                          await LiveApi.toggleAiReminder(r.id, val);
                          const identifier = user?.uid ? `beyounge-ai-${user.uid}-${r.id}` : null;
                          let synced = false;
                          try {
                            if (identifier) synced = val
                              ? await scheduleDailyCoachNotification('Beyounge AI Coach Reminder', r.title, Number(r.hourOfDay), Number(r.minute), identifier)
                              : await cancelCoachNotification(identifier);
                          } catch { synced = false; }
                          setReminders((previous) => previous.map((entry) => entry.id === r.id ? { ...entry, isEnabled: val } : entry));
                          await loadHub(false);
                          if (!synced) showToast('Reminder updated, but the device notification could not be updated.', 'info', true);
                        } catch {
                          showToast('Could not update the reminder.', 'error');
                        } finally {
                          endAction(key);
                        }
                      }}
                    />
                  </GlassCard>
                ))}
              </>
            )}
          </ScrollView>

          {tab === 'CHAT' && (
            <View
              style={[
                styles.composer,
                { backgroundColor: colors.surface, borderTopColor: colors.border },
              ]}
            >
              <TextInput
                value={prompt}
                editable={!asking}
                onChangeText={setPrompt}
                placeholder="Ask your AI Coach..."
                placeholderTextColor={colors.textTertiary}
                style={[styles.chatInput, { color: colors.text }]}
              />
              <Pressable
                onPress={() => askCoach()}
                disabled={asking || !prompt.trim()}
                style={[styles.sendBtn, { backgroundColor: Palette.purple }]}
              >
                <Ionicons name="send" size={16} color="#FFF" />
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  tabScroll: { maxHeight: 54 },
  tabBar: { paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { gap: 12 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  wizardTitle: { fontSize: 18, fontWeight: '800' },
  input: {
    height: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  choiceBtn: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  rowBtns: { flexDirection: 'row', gap: 10 },
  powerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  msgCard: { gap: 6 },
  msgHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  msgRole: { fontSize: 13, fontWeight: '800' },
  msgBody: { fontSize: 14, lineHeight: 20 },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowTitle: { fontSize: 14, fontWeight: '700' },
  calBtn: { padding: 8, borderRadius: 10, borderWidth: 1 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  chatInput: { flex: 1, fontSize: 14, minHeight: 36 },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

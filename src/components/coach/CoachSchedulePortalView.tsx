import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { Palette } from '../../theme/colors';
import { LiveApi } from '../../services/apiClient';
import { useToast } from '../../state/ToastContext';
import { ConsultationSlot } from '../../types/models';
import { GlassCard } from '../GlassCard';
import { PrimaryButton } from '../PrimaryButton';
import { withReadTimeout } from '../../utils/withReadTimeout';

export function CoachSchedulePortalView() {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();

  const [slots, setSlots] = useState<ConsultationSlot[]>([]);
  const [focus, setFocus] = useState('30m Form & Macro Assessment');
  const [hoursFromNow, setHoursFromNow] = useState('24');
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sharedProfiles, setSharedProfiles] = useState<Record<string, string>>({});
  const [responding, setResponding] = useState<string | null>(null);
  const [readingProfile, setReadingProfile] = useState<string | null>(null);
  const requestId = useRef(0);
  const pending = useRef(false);
  const responsePending = useRef(false);

  const load = () => {
    const id = ++requestId.current;
    withReadTimeout(LiveApi.getCoachPortalOverview())
      .then((res) => { if (id === requestId.current) { setSlots(res.slots); setLoadError(false); } })
      .catch(() => { if (id === requestId.current) setLoadError(true); })
      .finally(() => { if (id === requestId.current) setLoading(false); });
  };

  useEffect(() => {
    load();
    return () => { requestId.current += 1; };
  }, []);

  const handleAddSlot = async () => {
    const hrs = Number(hoursFromNow);
    if (!hoursFromNow.trim() || !Number.isFinite(hrs) || hrs < 1) {
      showToast('Enter a valid number of hours (at least 1).', 'error');
      return;
    }
    if (!focus.trim()) {
      showToast('Enter a consultation topic.', 'error');
      return;
    }
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      await LiveApi.createCoachSlot(Date.now() + hrs * 3600000, focus.trim());
      showToast('Consultation slot published!', 'success');
      setLoading(true);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create slot', 'error');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const showSharedProfile = async (slotId: string) => {
    if (readingProfile) return;
    setReadingProfile(slotId);
    try {
      const profileText = await withReadTimeout(LiveApi.getConsultationSharedProfile(slotId));
      setSharedProfiles((previous) => ({ ...previous, [slotId]: profileText }));
    } catch {
      showToast('Could not load the shared fitness profile.', 'error');
    } finally {
      setReadingProfile(null);
    }
  };

  const respondToSlot = async (slotId: string, accept: boolean) => {
    if (responsePending.current) return;
    responsePending.current = true;
    setResponding(slotId);
    try {
      await LiveApi.respondConsultation(slotId, accept);
      setSharedProfiles((previous) => { const next = { ...previous }; delete next[slotId]; return next; });
      showToast(accept ? 'Consultation approved.' : 'Consultation declined.', 'success');
      setLoading(true);
      load();
    } catch {
      showToast('Could not confirm the response. Refresh the schedule before trying again.', 'error');
      setLoadError(true);
    } finally {
      responsePending.current = false;
      setResponding(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.intro}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]}>Your schedule</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 4 }}>Publish availability and manage consultation requests.</Text>
        </View>
        <View style={[styles.introIcon, { backgroundColor: `${Palette.purple}18` }]}><Ionicons name="calendar-outline" size={22} color={Palette.purple} /></View>
      </View>

      {loading ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary }}>Loading schedule…</Text> : null}

      {loadError && <GlassCard>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not load the schedule.</Text>
        <Pressable accessibilityRole="button" onPress={() => { setLoading(true); load(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: Palette.purple }}>Try again</Text></Pressable>
      </GlassCard>}

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Add availability</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>Choose a topic and how many hours from now the session starts.</Text>
        <TextInput
          value={focus}
          onChangeText={setFocus}
          placeholder="Consultation Topic"
          placeholderTextColor={colors.textTertiary}
          accessibilityLabel="Consultation topic"
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <TextInput
          value={hoursFromNow}
          onChangeText={setHoursFromNow}
          keyboardType="number-pad"
          placeholder="Hours from now (e.g. 24)"
          placeholderTextColor={colors.textTertiary}
          accessibilityLabel="Hours from now"
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <PrimaryButton title="Publish availability" onPress={handleAddSlot} loading={saving} />
      </GlassCard>

      {!loading && !loadError && slots.length === 0 ? <GlassCard style={{ alignItems: 'center', gap: 8, paddingVertical: 22 }}><Ionicons name="calendar-outline" size={25} color={Palette.purple} /><Text style={{ color: colors.text, fontWeight: '700' }}>No sessions yet</Text><Text style={{ color: colors.textSecondary, fontSize: 12, textAlign: 'center' }}>Your availability and requests will appear here.</Text></GlassCard> : null}

      {slots.map((s) => (
        <GlassCard key={s.id} style={styles.slotRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.slotFocus, { color: colors.text }]}>
              {s.focus || '1:1 Consultation'}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              {new Date(Number(s.start_ms)).toLocaleString()} · {s.status}
              {s.memberName ? ` (${s.memberName})` : ''}
            </Text>
            {String(s.status).toLowerCase() === 'pending' && (
              <View style={{ gap: 8, marginTop: 8 }}>
                <Pressable accessibilityRole="button" disabled={!!readingProfile} onPress={() => { void showSharedProfile(String(s.id)); }} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={{ color: Palette.purple }}>{readingProfile === String(s.id) ? 'Loading profile…' : 'Review shared profile'}</Text>
                </Pressable>
                {sharedProfiles[String(s.id)] ? <Text style={{ color: colors.text }}>{sharedProfiles[String(s.id)]}</Text> : null}
                <View style={{ flexDirection: 'row', gap: 20 }}>
                  <Pressable accessibilityRole="button" disabled={!!responding} onPress={() => { void respondToSlot(String(s.id), true); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: Palette.purple }}>{responding === String(s.id) ? 'Saving…' : 'Approve'}</Text></Pressable>
                  <Pressable accessibilityRole="button" disabled={!!responding} onPress={() => { void respondToSlot(String(s.id), false); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.textSecondary }}>Decline</Text></Pressable>
                </View>
              </View>
            )}
          </View>
          {['BOOKED', 'APPROVED'].includes(String(s.status).toUpperCase()) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Join ${s.focus || 'consultation'} video call`}
              onPress={() =>
                router.push({
                  pathname: '/video-call/[roomName]',
                  params: { roomName: `consultation_${s.id}` },
                })
              }
              style={[styles.joinBtn, { backgroundColor: Palette.purple }]}
            >
              <Ionicons name="videocam" size={16} color="#FFF" />
            </Pressable>
          )}
        </GlassCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 112, gap: 12 },
  title: { fontSize: 22, fontWeight: '800' },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  introIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  card: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slotFocus: { fontSize: 14, fontWeight: '700' },
  joinBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

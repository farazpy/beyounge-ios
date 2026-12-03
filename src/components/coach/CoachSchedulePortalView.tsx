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
  const requestId = useRef(0);
  const pending = useRef(false);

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

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.title, { color: colors.text }]}>Consultation Schedule</Text>

      {loading ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary }}>Loading schedule…</Text> : null}

      {loadError && <GlassCard>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not load the schedule.</Text>
        <Pressable accessibilityRole="button" onPress={() => { setLoading(true); load(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: Palette.purple }}>Try again</Text></Pressable>
      </GlassCard>}

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Publish Open Slot</Text>
        <TextInput
          value={focus}
          onChangeText={setFocus}
          placeholder="Consultation Topic"
          placeholderTextColor={colors.textTertiary}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <TextInput
          value={hoursFromNow}
          onChangeText={setHoursFromNow}
          keyboardType="number-pad"
          placeholder="Hours from now (e.g. 24)"
          placeholderTextColor={colors.textTertiary}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <PrimaryButton title="Add Open Slot" onPress={handleAddSlot} loading={saving} />
      </GlassCard>

      {!loading && !loadError && slots.length === 0 ? <Text style={{ color: colors.textSecondary }}>No consultation slots yet.</Text> : null}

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
          </View>
          {s.status === 'BOOKED' && (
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

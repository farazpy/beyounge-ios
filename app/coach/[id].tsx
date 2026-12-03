import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { LiveApi } from '../../src/services/apiClient';
import {
  CoachClientCare,
  ConsultationSlot,
  getEffectiveAvatar,
  UserProfile,
} from '../../src/types/models';
import { Palette } from '../../src/theme/colors';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { DumbbellLoadingIndicator } from '../../src/components/DumbbellLoadingIndicator';
import { withReadTimeout } from '../../src/utils/withReadTimeout';

export default function CoachDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  return <CoachDetailContent key={`${user?.uid || 'signed-out'}:${id || 'missing'}`} id={id} />;
}

function CoachDetailContent({ id }: { id?: string }) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();

  const [coach, setCoach] = useState<UserProfile | null>(null);
  const [appInfo, setAppInfo] = useState<Record<string, unknown> | null>(null);
  const [slots, setSlots] = useState<ConsultationSlot[]>([]);
  const [care, setCare] = useState<CoachClientCare | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [reviewSaving, setReviewSaving] = useState(false);
  const requestPending = useRef(false);
  const bookingPending = useRef(false);
  const reviewPending = useRef(false);
  const loadVersion = useRef(0);
  const [requestNote, setRequestNote] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [reviewStars, setReviewStars] = useState(5);
  const [currentTime, setCurrentTime] = useState<number | null>(null);

  useEffect(() => {
    const refreshClock = () => setCurrentTime(Date.now());
    const initial = setTimeout(refreshClock, 0);
    const timer = setInterval(refreshClock, 30000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, []);

  const load = useCallback(async () => {
    if (!id) {
      setLoadError('This coach link is invalid.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    const current = ++loadVersion.current;
    try {
      const res = await withReadTimeout(LiveApi.getCoachDetail(id));
      if (current !== loadVersion.current) return;
      setCoach(res.coach);
      setAppInfo(res.application);
      setSlots(res.slots);
      setCare(res.care);
    } catch {
      if (current === loadVersion.current) setLoadError('Unable to load this coach. Please try again.');
    } finally {
      if (current === loadVersion.current) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // Loading and retry state are owned by this async coach fetch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => { loadVersion.current += 1; };
  }, [load]);

  const handleRequestCoaching = async () => {
    if (!id || requestPending.current) return;
    requestPending.current = true;
    setRequesting(true);
    const note = requestNote;
    try {
      await LiveApi.requestCoach(
        id,
        note.trim() || 'Looking for structured 1:1 coaching & macro check-ins.'
      );
      setRequestNote((current) => current === note ? '' : current);
      showToast('Coaching request sent!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Request failed', 'error');
    } finally {
      requestPending.current = false;
      setRequesting(false);
    }
  };

  const handleBookSlot = async (slot: ConsultationSlot) => {
    if (!id || bookingPending.current) return;
    bookingPending.current = true;
    setBookingId(String(slot.id));
    try {
      await LiveApi.bookConsultationSlot(id, slot.id, slot.focus || '1:1 Consultation');
      showToast('Consultation request sent. The coach must approve it.', 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Booking failed', 'error');
    } finally {
      bookingPending.current = false;
      setBookingId(null);
    }
  };

  if (loading && !coach) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <View style={styles.center}>
          <DumbbellLoadingIndicator label="Loading coach..." />
        </View>
      </SafeAreaView>
    );
  }

  if (!coach) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <View style={[styles.center, { padding: 24, gap: 16 }]}>
          <Text style={{ color: colors.text, textAlign: 'center' }}>{loadError || 'Coach not found.'}</Text>
          {id ? <PrimaryButton title="Try again" onPress={() => { void load(); }} /> : null}
          <PrimaryButton title="Go back" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.text }]}>
          {coach.displayName || coach.username}
        </Text>
        <Pressable onPress={() => router.push({ pathname: '/chat/[uid]', params: { uid: coach.uid } })}>
          <Ionicons name="chatbubble-ellipses-outline" size={22} color={Palette.purple} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loadError && <Pressable accessibilityRole="button" onPress={() => { void load(); }} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{loadError} Tap to retry.</Text>
        </Pressable>}
        <GlassCard style={styles.heroCard}>
          <Image source={{ uri: getEffectiveAvatar(coach) }} style={styles.avatar} />
          <Text style={[styles.name, { color: colors.text }]}>
            {coach.displayName || coach.username}
          </Text>
          <Text style={[styles.sub, { color: Palette.purple }]}>
            {String(appInfo?.specialization || coach.fitnessGoal || 'Performance Coaching')}
            {appInfo?.monthlyFee ? ` · ₹${appInfo.monthlyFee}/mo` : ''}
          </Text>
          {appInfo?.cityLocation ? (
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              📍 {String(appInfo.cityLocation)} · {String(appInfo.experienceYears || '3+')} yrs exp
            </Text>
          ) : null}
          <Text style={[styles.bio, { color: colors.textSecondary }]}>
            {coach.bio || 'Helping athletes reach peak body composition and strength.'}
          </Text>
        </GlassCard>

        {care && (care.published_training || care.published_nutrition) ? (
          <GlassCard style={styles.card}>
            <Text style={[styles.sectionTitle, { color: Palette.emerald }]}>
              Your Published Care Plan (Rev {care.revision})
            </Text>
            {care.published_training ? (
              <Text style={[styles.planText, { color: colors.text }]}>
                Training: {care.published_training}
              </Text>
            ) : null}
            {care.published_nutrition ? (
              <Text style={[styles.planText, { color: colors.textSecondary }]}>
                Nutrition: {care.published_nutrition}
              </Text>
            ) : null}
          </GlassCard>
        ) : null}

        <GlassCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Request 1:1 Coaching
          </Text>
          <TextInput
            value={requestNote}
            onChangeText={setRequestNote}
            placeholder="Share your goal, equipment, and schedule..."
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
          <PrimaryButton title="Send Coaching Inquiry" onPress={handleRequestCoaching} loading={requesting} />
        </GlassCard>

        <GlassCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Consultation Slots
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>Requesting a slot shares your fitness profile and goals with this coach for review.</Text>
          {slots.length === 0 ? (
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              No upcoming slots listed right now.
            </Text>
          ) : (
            slots.map((slot) => (
              <View key={slot.id} style={[styles.slotRow, { borderColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                    {slot.focus || '1:1 Consultation'}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    {new Date(Number(slot.start_ms)).toLocaleString()}
                  </Text>
                </View>
                {currentTime !== null && ['OPEN', 'AVAILABLE'].includes(String(slot.status).toUpperCase()) && Number(slot.start_ms) > currentTime ? (
                  <Pressable
                    onPress={() => handleBookSlot(slot)}
                    disabled={bookingId !== null}
                    accessibilityRole="button"
                    accessibilityLabel="Request consultation"
                    accessibilityState={{ disabled: bookingId !== null }}
                    style={[styles.bookBtn, { backgroundColor: Palette.purple }]}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>{bookingId === String(slot.id) ? 'Requesting…' : 'Request'}</Text>
                  </Pressable>
                ) : ['BOOKED', 'APPROVED'].includes(String(slot.status).toUpperCase()) ? (
                  <Pressable
                    onPress={() => router.push({ pathname: '/video-call/[roomName]', params: { roomName: `consultation_${slot.id}` } })}
                    accessibilityRole="button"
                    accessibilityLabel="Join consultation video call"
                    style={[styles.bookBtn, { backgroundColor: Palette.purple }]}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Join</Text>
                  </Pressable>
                ) : (
                  <Text style={{ color: Palette.emerald, fontWeight: '700', fontSize: 12 }}>
                    {['OPEN', 'AVAILABLE'].includes(String(slot.status).toUpperCase()) ? 'Expired' : slot.status}
                  </Text>
                )}
              </View>
            ))
          )}
        </GlassCard>

        <GlassCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Leave a Review</Text>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((st) => (
              <Pressable key={st} onPress={() => setReviewStars(st)}>
                <Ionicons
                  name={st <= reviewStars ? 'star' : 'star-outline'}
                  size={24}
                  color={Palette.orange}
                />
              </Pressable>
            ))}
          </View>
          <TextInput
            value={reviewText}
            onChangeText={setReviewText}
            placeholder="Share your coaching experience..."
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
          <PrimaryButton
            title="Submit Review"
            loading={reviewSaving}
            onPress={async () => {
              if (reviewPending.current) return;
              reviewPending.current = true;
              setReviewSaving(true);
              const submittedText = reviewText;
              try {
                await LiveApi.submitCoachReview(coach.uid, reviewStars, submittedText.trim());
                setReviewText((current) => current === submittedText ? '' : current);
                showToast('Review saved!', 'success');
                await load();
              } catch {
                showToast('Could not submit review. Please try again.', 'error');
              } finally {
                reviewPending.current = false;
                setReviewSaving(false);
              }
            }}
          />
        </GlassCard>
      </ScrollView>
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
  topTitle: { fontSize: 17, fontWeight: '800' },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  heroCard: { alignItems: 'center', gap: 6 },
  avatar: { width: 84, height: 84, borderRadius: 42 },
  name: { fontSize: 20, fontWeight: '800' },
  sub: { fontSize: 13, fontWeight: '700' },
  bio: { fontSize: 13, textAlign: 'center', lineHeight: 19, marginTop: 4 },
  card: { gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  planText: { fontSize: 13, lineHeight: 19 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  bookBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10 },
  starsRow: { flexDirection: 'row', gap: 8 },
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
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
import { LiveApi } from '../../src/services/apiClient';
import { CoachSummary, ConsultationSlot, getEffectiveAvatar } from '../../src/types/models';
import { Palette } from '../../src/theme/colors';
import { GlassCard } from '../../src/components/GlassCard';
import { DumbbellLoadingIndicator } from '../../src/components/DumbbellLoadingIndicator';
import { CoachSchedulePortalView } from '../../src/components/coach/CoachSchedulePortalView';
import { withReadTimeout } from '../../src/utils/withReadTimeout';

type CoachHubTab = 'PERSONAL' | 'DIRECTORY' | 'MENTOR';
const SPECIALTIES = ['All', 'Strength', 'Fat Loss', 'Hypertrophy', 'Mobility', 'Nutrition'] as const;

export default function CoachesMarketplaceScreen() {
  const { user } = useAuth();
  return <CoachesMarketplaceContent key={user?.uid || 'signed-out'} />;
}

function CoachesMarketplaceContent() {
  const { colors, isDark } = useTheme();
  const { user, profile } = useAuth();
  const router = useRouter();

  const isCoach = (profile?.role || '').toLowerCase() === 'coach';
  const [activeTab, setActiveTab] = useState<CoachHubTab>('DIRECTORY');
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('All');
  const [coaches, setCoaches] = useState<CoachSummary[]>([]);
  const [consultations, setConsultations] = useState<ConsultationSlot[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const requestId = useRef(0);
  const selectedTabManually = useRef(false);

  const loadCoaches = useCallback(async (isRefresh = false) => {
    if (!user?.uid) return;
    const current = ++requestId.current;
    if (isRefresh) setRefreshing(true);
    try {
      const [list, upcoming] = await Promise.allSettled([
        withReadTimeout(LiveApi.getCoaches()),
        withReadTimeout(LiveApi.getUpcomingConsultations()),
      ]);
      if (current !== requestId.current) return;
      const errors: string[] = [];
      if (list.status === 'fulfilled') setCoaches(list.value);
      else errors.push('coaches');
      if (upcoming.status === 'fulfilled') setConsultations(upcoming.value);
      else errors.push('consultations');
      setLoadErrors(errors);
      if (upcoming.status === 'fulfilled' && upcoming.value.length > 0 && !isRefresh && !selectedTabManually.current) {
        setActiveTab('MENTOR');
      }
    } catch {
      if (current === requestId.current) setLoadErrors(['coach information']);
    } finally {
      if (current === requestId.current) { setLoading(false); setRefreshing(false); }
    }
  }, [user?.uid]);

  useEffect(() => {
    let active = true;
    if (!isCoach) void Promise.resolve().then(() => { if (active) void loadCoaches(); });
    return () => { active = false; requestId.current += 1; };
  }, [loadCoaches, isCoach]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return coaches.filter((c) => {
      const text = `${c.displayName || ''} ${c.username || ''} ${c.bio || ''} ${c.fitnessGoal || ''} ${c.specialization || ''}`.toLowerCase();
      if (q && !text.includes(q)) return false;
      if (selectedSpecialty !== 'All' && !text.includes(selectedSpecialty.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [coaches, query, selectedSpecialty]);

  if (isCoach) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.kicker, { color: Palette.secondary }]}>COACH SCHEDULE</Text>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Consultations</Text>
          </View>
        </View>
        <CoachSchedulePortalView />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.kicker, { color: Palette.secondary }]}>YOUR TRAINING, YOUR WAY</Text>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Coaching</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Become a coach" onPress={() => router.push('/coach-register')} style={[styles.becomeButton, { backgroundColor: `${Palette.secondary}18` }]}>
          <Text style={{ color: Palette.secondary, fontWeight: '700', fontSize: 12 }}>Become a coach</Text>
        </Pressable>
      </View>

      <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: colors.fill }]}>
        {([
          { key: 'PERSONAL', title: 'AI Coach', icon: 'sparkles-outline' },
          { key: 'DIRECTORY', title: 'Coaches', icon: 'people-outline' },
          { key: 'MENTOR', title: 'My Mentor', icon: 'ribbon-outline' },
        ] as const).map((tab) => {
          const selected = activeTab === tab.key;
          return <Pressable key={tab.key} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => { selectedTabManually.current = true; setActiveTab(tab.key); }} style={[styles.tab, selected && { backgroundColor: colors.surface }]}>
            <Ionicons name={tab.icon} size={15} color={selected ? Palette.secondary : colors.textSecondary} />
            <Text numberOfLines={1} style={{ color: selected ? Palette.secondary : colors.textSecondary, fontSize: 11.5, fontWeight: selected ? '800' : '600' }}>{tab.title}</Text>
          </Pressable>;
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadCoaches(true)}
            tintColor={Palette.secondary}
          />
        }
      >
        {loadErrors.length > 0 && <Pressable accessibilityRole="button" onPress={() => { void loadCoaches(true); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not refresh {loadErrors.join(' and ')}. Tap to retry.</Text>
        </Pressable>}
        {activeTab === 'PERSONAL' && (
          <View style={{ gap: 12 }}>
            <GlassCard
              style={{
                backgroundColor: isDark ? '#151026' : '#F4F1FF',
                borderColor: `${Palette.secondary}55`,
                gap: 10,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.aiAvatar, { backgroundColor: Palette.secondary }]}>
                  <Ionicons name="sparkles" size={22} color="#FFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: Palette.secondary, fontSize: 11, fontWeight: '800' }}>
                    PERSONAL AI
                  </Text>
                  <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800' }}>
                    Your AI coach
                  </Text>
                </View>
              </View>
              <Text style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 19 }}>
                Ask questions, explore your training, and get support with your fitness goals.
              </Text>
              <Pressable
                onPress={() => router.push('/ai-coach')}
                style={[styles.launchAiBtn, { backgroundColor: Palette.secondary }]}
              >
                <Ionicons name="chatbubbles" size={16} color="#FFF" />
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13.5 }}>
                  Open AI coach
                </Text>
              </Pressable>
            </GlassCard>
          </View>
        )}

        {activeTab === 'DIRECTORY' && (
          <>
            <View style={styles.directoryIntro}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.3 }}>Find your coach</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 4 }}>Find the right support for your goals.</Text>
              </View>
              <View style={[styles.directoryIcon, { backgroundColor: `${Palette.secondary}1A` }]}><Ionicons name="barbell-outline" size={22} color={Palette.secondary} /></View>
            </View>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="search" size={17} color={colors.textSecondary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search coaches or specialties"
                placeholderTextColor={colors.textTertiary}
                accessibilityLabel="Search coaches or specialties"
                style={[styles.searchInput, { color: colors.text }]}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.specRow}>
              {SPECIALTIES.map((sp) => {
                const active = selectedSpecialty === sp;
                return (
                  <Pressable
                    key={sp}
                    onPress={() => setSelectedSpecialty(sp)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.specChip,
                      {
                        backgroundColor: active ? Palette.secondary : colors.surface,
                        borderColor: active ? Palette.secondary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                      {sp}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {!loading && filtered.length > 0 && <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>{filtered.length} {filtered.length === 1 ? 'coach' : 'coaches'} found</Text>}

            {loading ? (
              <DumbbellLoadingIndicator label="Loading coaches..." />
            ) : filtered.length === 0 ? (
              <GlassCard>
                <Text style={[styles.empty, { color: colors.textSecondary }]}>
                  {loadErrors.includes('coaches') ? 'Coach directory is unavailable.' : 'No coaches found. Try another search or specialty.'}
                </Text>
              </GlassCard>
            ) : (
              filtered.map((coach) => (
                <Pressable
                  key={coach.uid}
                  accessibilityRole="button"
                  accessibilityLabel={`View ${coach.displayName || coach.username || 'coach'} profile`}
                  onPress={() => router.push({ pathname: '/coach/[id]', params: { id: coach.uid } })}
                >
                  <GlassCard style={styles.coachCard}>
                    <Image source={{ uri: getEffectiveAvatar(coach) }} style={styles.avatar} />
                    <View style={{ flex: 1 }}>
                      <View style={styles.nameRow}>
                        <Text style={[styles.name, { color: colors.text }]}>
                          {coach.displayName || coach.username}
                        </Text>
                        {coach.isVerified && (
                          <Ionicons name="checkmark-circle" size={15} color="#2196F3" />
                        )}
                      </View>
                      <Text numberOfLines={2} style={[styles.bio, { color: colors.textSecondary }]}>
                        {coach.specialization || coach.bio || coach.fitnessGoal || 'Beyounge coach'}
                      </Text>
                      <View style={styles.metaRow}>
                        <Ionicons name="star" size={13} color={Palette.orange} />
                        <Text style={[styles.rating, { color: colors.text }]}>
                          {coach.reviewCount > 0 ? `${coach.avgRating.toFixed(1)} (${coach.reviewCount})` : 'No reviews yet'}
                        </Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                  </GlassCard>
                </Pressable>
              ))
            )}
          </>
        )}

        {activeTab === 'MENTOR' && (
          <View style={{ gap: 12 }}>
            {consultations.length === 0 ? (
              <GlassCard style={{ alignItems: 'center', paddingVertical: 24, gap: 8 }}>
                <Ionicons name="ribbon-outline" size={32} color={Palette.secondary} />
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>
                  {loadErrors.includes('consultations') ? 'Consultations unavailable' : 'No 1:1 Consultations Scheduled'}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 13, textAlign: 'center' }}>
                  {loadErrors.includes('consultations') ? 'Refresh to try again.' : 'Browse verified coaches to subscribe or book a 1-on-1 video consultation.'}
                </Text>
                <Pressable
                  onPress={() => setActiveTab('DIRECTORY')}
                  style={[styles.launchAiBtn, { backgroundColor: Palette.secondary, marginTop: 6, paddingHorizontal: 18 }]}
                >
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>Browse Coaches</Text>
                </Pressable>
              </GlassCard>
            ) : (
              <GlassCard style={{ gap: 10 }}>
                <Text style={{ color: Palette.emerald, fontWeight: '800', fontSize: 15 }}>
                  Upcoming 1:1 Video Consultations
                </Text>
                {consultations.map((c) => (
                  <View key={c.id} style={[styles.consultRow, { borderTopColor: colors.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13.5 }}>
                        {c.focus || 'Coaching Call'}
                      </Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                        {new Date(Number(c.start_ms)).toLocaleString()}
                      </Text>
                    </View>
                    {['APPROVED', 'BOOKED'].includes(String(c.status).toUpperCase()) ? <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Join consultation video call"
                      onPress={() =>
                        router.push({
                          pathname: '/video-call/[roomName]',
                          params: { roomName: `consultation_${c.id}` },
                        })
                      }
                      style={[styles.joinBtn, { backgroundColor: Palette.secondary }]}
                    >
                      <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Join Call</Text>
                    </Pressable> : <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>{String(c.status).toLowerCase() === 'pending' ? 'Awaiting approval' : c.status}</Text>}
                  </View>
                ))}
              </GlassCard>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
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
    paddingBottom: 6,
  },
  kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.9 },
  headerTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  becomeButton: { minHeight: 38, paddingHorizontal: 12, borderRadius: 12, justifyContent: 'center' },
  tabs: { flexDirection: 'row', marginHorizontal: 16, marginTop: 10, padding: 4, borderRadius: 15, gap: 2 },
  tab: { flex: 1, minHeight: 42, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  content: { padding: 16, paddingBottom: 112, gap: 12 },
  directoryIntro: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  directoryIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  aiAvatar: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  launchAiBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontSize: 14 },
  specRow: { gap: 8 },
  specChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  coachCard: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18 },
  avatar: { width: 62, height: 62, borderRadius: 20 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { fontSize: 16, fontWeight: '800' },
  bio: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 7 },
  rating: { fontSize: 12, fontWeight: '700' },
  empty: { fontSize: 14, textAlign: 'center', paddingVertical: 14 },
  consultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  joinBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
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
import * as Contacts from 'expo-contacts';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { Palette } from '../../src/theme/colors';
import { LiveApi } from '../../src/services/apiClient';
import { useToast } from '../../src/state/ToastContext';
import { getEffectiveAvatar, LiveStreamSummary, UserProfile } from '../../src/types/models';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { DumbbellLoadingIndicator } from '../../src/components/DumbbellLoadingIndicator';
import { withReadTimeout } from '../../src/utils/withReadTimeout';

type CommunityFilter = 'ALL' | 'COACHES' | 'ATHLETES' | 'FOLLOWING';
type CommunitySort = 'SCORE' | 'FOLLOWERS';

export default function CommunityScreen() {
  const { user } = useAuth();
  return <CommunityContent key={user?.uid || 'signed-out'} />;
}

function CommunityContent() {
  const { colors } = useTheme();
  const { user, profile } = useAuth();
  const userId = user?.uid;
  const profileUid = profile?.uid;
  const { showToast } = useToast();
  const router = useRouter();

  const [topUsers, setTopUsers] = useState<UserProfile[]>([]);
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [followingReady, setFollowingReady] = useState(false);
  const [requestedIds, setRequestedIds] = useState<Set<string>>(new Set());
  const followPending = useRef(new Set<string>());
  const followRevision = useRef(0);
  const loadVersion = useRef(0);
  const morePending = useRef(false);
  const [liveStreams, setLiveStreams] = useState<LiveStreamSummary[]>([]);
  const [contactMatches, setContactMatches] = useState<UserProfile[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<CommunityFilter>('ALL');
  const [selectedSort, setSelectedSort] = useState<CommunitySort>('SCORE');
  const [offset, setOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!userId || !profileUid) return;
      const version = ++loadVersion.current;
      const followingVersion = followRevision.current;
      if (isRefresh) setRefreshing(true);
      setErrorMsg(null);
      try {
        const [data, myFollowing] = await Promise.all([
          withReadTimeout(LiveApi.getCommunityOverview(0)),
          withReadTimeout(LiveApi.getFollowing(profileUid)).then((value) => ({ value })).catch(() => null),
        ]);
        if (version !== loadVersion.current) return;
        setTopUsers(data.topUsers);
        setMembers(data.members);
        setLiveStreams(data.liveStreams);
        if (followingVersion === followRevision.current) setRequestedIds(new Set(data.requestedIds));
        if (myFollowing && followingVersion === followRevision.current) {
          setFollowingIds(new Set(myFollowing.value.map((u) => u.uid)));
          setFollowingReady(true);
        }
        else if (!myFollowing) showToast('Could not refresh following status.', 'error');
        setOffset(data.members.length);
        setHasMore(data.members.length >= 20);
        setLoadMoreError(false);
      } catch (err) {
        if (version === loadVersion.current) setErrorMsg(err instanceof Error ? err.message : 'Unable to load Community');
      } finally {
        if (version === loadVersion.current) { setLoading(false); setRefreshing(false); }
      }
    },
    [userId, profileUid, showToast]
  );

  useEffect(() => {
    if (userId) {
      // The async request owns loading/error state for this screen.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void load();
    }
    return () => { loadVersion.current += 1; };
  }, [userId, load]);

  const handleLoadMore = async () => {
    if (morePending.current || !hasMore) return;
    morePending.current = true;
    const version = loadVersion.current;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const next = await withReadTimeout(LiveApi.getCommunityOverview(offset));
      if (version !== loadVersion.current) return;
      if (next.members.length === 0) {
        setHasMore(false);
      } else {
        setMembers((prev) => {
          const seen = new Set(prev.map((m) => m.uid));
          return [...prev, ...next.members.filter((m) => !seen.has(m.uid))];
        });
        setOffset((o) => o + next.members.length);
        if (next.members.length < 20) setHasMore(false);
      }
    } catch {
      if (version === loadVersion.current) setLoadMoreError(true);
    } finally {
      morePending.current = false;
      setLoadingMore(false);
    }
  };

  const handleToggleFollow = async (target: UserProfile) => {
    const uid = target.uid;
    if (!followingReady) {
      showToast('Following status is unavailable. Refresh and try again.', 'error');
      return;
    }
    const currentlyFollowing = followingIds.has(uid);
    const currentlyRequested = requestedIds.has(uid);
    if (followPending.current.has(uid)) return;
    followPending.current.add(uid);

    try {
      if (currentlyFollowing || currentlyRequested) {
        await LiveApi.unfollowUser(uid);
        setFollowingIds((prev) => { const next = new Set(prev); next.delete(uid); return next; });
        setRequestedIds((prev) => { const next = new Set(prev); next.delete(uid); return next; });
      } else {
        const result = await LiveApi.followUser(uid);
        if (result.status === 'requested') {
          setRequestedIds((prev) => new Set(prev).add(uid));
        } else if (result.status === 'following') {
          setFollowingIds((prev) => new Set(prev).add(uid));
        }
      }
      followRevision.current += 1;
    } catch {
      showToast('Could not update follow status. Please try again.', 'error');
    } finally {
      followPending.current.delete(uid);
    }
  };

  const handleFindFriends = async () => {
    try {
      const { status } = await Contacts.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Contacts Permission', 'Allow contacts access to discover friends on Beyounge.');
        return;
      }
      const { data } = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails],
      });
      const payload = data.slice(0, 200).map((c) => ({
        phone: c.phoneNumbers?.[0]?.number || '',
        email: c.emails?.[0]?.email || '',
      }));
      const matches = await LiveApi.syncContacts(payload);
      setContactMatches(matches);
      showToast(
        matches.length > 0
          ? `Found ${matches.length} friends on Beyounge!`
          : 'No matching contacts found yet.',
        'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Contacts sync failed', 'error');
    }
  };

  const coachCount = useMemo(
    () => members.filter((m) => (m.role || '').toLowerCase() === 'coach').length,
    [members]
  );
  const athleteCount = useMemo(
    () => members.filter((m) => (m.role || '').toLowerCase() !== 'coach').length,
    [members]
  );
  const followingInDirCount = useMemo(
    () => members.filter((m) => followingIds.has(m.uid)).length,
    [members, followingIds]
  );

  const visibleMembers = useMemo(() => {
    let list = members;
    if (selectedFilter === 'COACHES') {
      list = list.filter((m) => (m.role || '').toLowerCase() === 'coach');
    } else if (selectedFilter === 'ATHLETES') {
      list = list.filter((m) => (m.role || '').toLowerCase() !== 'coach');
    } else if (selectedFilter === 'FOLLOWING') {
      list = list.filter((m) => followingIds.has(m.uid));
    }
    const q = searchQuery.trim().replace(/^@/, '').toLowerCase();
    if (q) {
      list = list.filter(
        (m) =>
          (m.displayName || '').toLowerCase().includes(q) ||
          (m.username || '').toLowerCase().includes(q) ||
          (m.fitnessGoal || '').toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) =>
      selectedSort === 'FOLLOWERS'
        ? Number(b.followerCount || 0) - Number(a.followerCount || 0)
        : Number(b.fitnessScore ?? b.fitness_score ?? 0) - Number(a.fitnessScore ?? a.fitness_score ?? 0)
    );
  }, [members, selectedFilter, selectedSort, searchQuery, followingIds]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Dedicated Android Community Header (NO DashboardHeader clutter) */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: Palette.emerald }]}>ATHLETIC NETWORK</Text>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Community</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '500' }}>
            {members.length > 0
              ? `${members.length} members • ${coachCount} coaches`
              : 'Connect with coaches & ranked athletes'}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => router.push('/achievements')}
            style={[styles.iconPill, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="trophy-outline" size={18} color={Palette.orange} />
          </Pressable>
          <Pressable
            onPress={handleFindFriends}
            style={[styles.friendsBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="people-outline" size={16} color={Palette.emerald} />
            <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700' }}>Friends</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={Palette.emerald}
          />
        }
      >
        {loading && topUsers.length === 0 ? (
          <DumbbellLoadingIndicator label="Loading Community..." />
        ) : errorMsg ? (
          <GlassCard style={{ gap: 10 }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{errorMsg}</Text>
            <PrimaryButton title="Retry" onPress={() => load(true)} />
          </GlassCard>
        ) : (
          <>
            {liveStreams.length > 0 && (
              <GlassCard>
                <Text style={[styles.sectionTitle, { color: Palette.red }]}>● LIVE NOW</Text>
                {liveStreams.map((stream) => (
                  <Pressable
                    key={stream.roomName}
                    onPress={() =>
                      router.push({ pathname: '/live/[roomName]', params: { roomName: stream.roomName } })
                    }
                    style={[styles.rowItem, { borderColor: colors.border }]}
                  >
                    <Image source={{ uri: stream.hostPhoto || '' }} style={styles.avatar} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.name, { color: colors.text }]}>
                        {stream.title || 'Live Workout Stream'}
                      </Text>
                      <Text style={[styles.sub, { color: colors.textSecondary }]}>
                        Host: {stream.hostName} · {stream.viewerCount || 0} watching
                      </Text>
                    </View>
                    <Ionicons name="enter-outline" size={20} color={Palette.red} />
                  </Pressable>
                ))}
              </GlassCard>
            )}

            {contactMatches.length > 0 && (
              <GlassCard>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Friends From Contacts
                </Text>
                {contactMatches.map((u) => (
                  <Pressable
                    key={u.uid}
                    onPress={() => router.push({ pathname: '/user/[uid]', params: { uid: u.uid } })}
                    style={[styles.rowItem, { borderColor: colors.border }]}
                  >
                    <Image source={{ uri: getEffectiveAvatar(u) }} style={styles.avatar} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.name, { color: colors.text }]}>
                        {u.displayName || u.username}
                      </Text>
                      <Text style={[styles.sub, { color: colors.textSecondary }]}>@{u.username}</Text>
                    </View>
                  </Pressable>
                ))}
              </GlassCard>
            )}

            {/* Top FitScore Leaders */}
            {topUsers.length > 0 && (
              <GlassCard>
                <View style={styles.spotHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="stats-chart" size={16} color={Palette.emerald} />
                    <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
                      Top FitScore Leaders
                    </Text>
                  </View>
                  <Text style={{ color: Palette.emerald, fontSize: 11, fontWeight: '700' }}>
                    Live Ranking
                  </Text>
                </View>
                {topUsers.map((u, idx) => {
                  const pts = Math.max(0, Math.round(u.fitnessScore ?? u.fitness_score ?? 0));
                  return (
                    <Pressable
                      key={u.uid}
                      onPress={() => router.push({ pathname: '/user/[uid]', params: { uid: u.uid } })}
                      style={[styles.rowItem, { borderColor: colors.border }]}
                    >
                      <Text style={[styles.rank, { color: Palette.emerald }]}>#{idx + 1}</Text>
                      <Image source={{ uri: getEffectiveAvatar(u) }} style={styles.avatar} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.name, { color: colors.text }]}>
                          {u.displayName || u.username}
                        </Text>
                        <Text style={[styles.sub, { color: colors.textSecondary }]}>
                          @{u.username} · {u.currentStreak || 0}d streak
                        </Text>
                      </View>
                      <Text style={[styles.score, { color: Palette.emerald }]}>{pts} pts</Text>
                    </Pressable>
                  );
                })}
              </GlassCard>
            )}

            {/* Search Input inside Community */}
            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="search" size={16} color={colors.textSecondary} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search members, coaches, goals..."
                placeholderTextColor={colors.textTertiary}
                style={{ flex: 1, color: colors.text, fontSize: 13.5 }}
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>

            {/* Filter Chips with Counts + Sort Cycler */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {(
                [
                  { id: 'ALL', label: 'All', count: members.length },
                  { id: 'COACHES', label: 'Coaches', count: coachCount },
                  { id: 'ATHLETES', label: 'Athletes', count: athleteCount },
                  { id: 'FOLLOWING', label: 'Following', count: followingInDirCount },
                ] as const
              ).map((f) => {
                const active = selectedFilter === f.id;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => setSelectedFilter(f.id)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? Palette.emerald : colors.surface,
                        borderColor: active ? Palette.emerald : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                      {f.label} · {f.count}
                    </Text>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => setSelectedSort((s) => (s === 'SCORE' ? 'FOLLOWERS' : 'SCORE'))}
                style={[styles.filterChip, { backgroundColor: colors.fill, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 4 }]}
              >
                <Ionicons name="swap-vertical" size={14} color={Palette.secondary} />
                <Text style={{ color: Palette.secondary, fontSize: 12, fontWeight: '700' }}>
                  {selectedSort === 'SCORE' ? 'Score' : 'Followers'}
                </Text>
              </Pressable>
            </ScrollView>

            {/* Member Directory with Inline Follow Buttons */}
            <GlassCard>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Member Directory ({visibleMembers.length})
              </Text>
              {visibleMembers.length === 0 ? (
                <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                  No members match the active filter.
                </Text>
              ) : (
                visibleMembers.map((u) => {
                  const isSelf = u.uid === profile?.uid;
                  const isFollowing = followingIds.has(u.uid);
                  const isRequested = requestedIds.has(u.uid);
                  return (
                    <Pressable
                      key={u.uid}
                      onPress={() => router.push({ pathname: '/user/[uid]', params: { uid: u.uid } })}
                      style={[styles.rowItem, { borderColor: colors.border }]}
                    >
                      <Image source={{ uri: getEffectiveAvatar(u) }} style={styles.avatar} />
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
                            {u.displayName || u.username}
                          </Text>
                          {u.isVerified && <Ionicons name="checkmark-circle" size={13} color="#2196F3" />}
                        </View>
                        <Text numberOfLines={1} style={[styles.sub, { color: colors.textSecondary }]}>
                          {u.fitnessGoal || 'Beyounge Athlete'}
                        </Text>
                      </View>
                      {!isSelf && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${isRequested ? 'Cancel follow request for' : isFollowing ? 'Unfollow' : 'Follow'} ${u.displayName || u.username}`}
                          onPress={(event) => {
                            event.stopPropagation();
                            handleToggleFollow(u).catch(() => {});
                          }}
                          style={[
                            styles.followBtn,
                            {
                              backgroundColor: isFollowing || isRequested ? colors.fill : Palette.emerald,
                              borderColor: isFollowing || isRequested ? colors.border : Palette.emerald,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: isFollowing || isRequested ? colors.textSecondary : '#FFF',
                              fontSize: 11.5,
                              fontWeight: '700',
                            }}
                          >
                            {isFollowing ? 'Following' : isRequested ? 'Requested' : 'Follow'}
                          </Text>
                        </Pressable>
                      )}
                    </Pressable>
                  );
                })
              )}

              {loadMoreError && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Retry loading more members"
                  accessibilityState={{ disabled: loadingMore, busy: loadingMore }}
                  onPress={handleLoadMore}
                  disabled={loadingMore}
                  style={{ minHeight: 44, paddingTop: 14, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ color: Palette.red, fontWeight: '700', fontSize: 13 }}>
                    {loadingMore ? 'Retrying members…' : 'Could not load more members. Tap to retry.'}
                  </Text>
                </Pressable>
              )}
              {hasMore && !loadMoreError && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={loadingMore ? 'Loading more members' : 'Load more members'}
                  accessibilityState={{ disabled: loadingMore, busy: loadingMore }}
                  onPress={handleLoadMore}
                  disabled={loadingMore}
                  style={{ paddingTop: 14, alignItems: 'center' }}
                >
                  <Text style={{ color: Palette.emerald, fontWeight: '700', fontSize: 13 }}>
                    {loadingMore ? 'Loading more...' : 'Load More Members'}
                  </Text>
                </Pressable>
              )}
            </GlassCard>
          </>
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
    paddingBottom: 10,
    gap: 10,
  },
  kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.9 },
  headerTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  iconPill: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendsBtn: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  content: { padding: 16, paddingBottom: 112, gap: 14 },
  spotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  searchBox: {
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterRow: { gap: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rank: { width: 26, fontSize: 14, fontWeight: '800' },
  avatar: { width: 42, height: 42, borderRadius: 21 },
  name: { fontSize: 14, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 1 },
  score: { fontSize: 13, fontWeight: '800' },
  followBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
});

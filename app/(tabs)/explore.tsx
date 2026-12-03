import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { Palette } from '../../src/theme/colors';
import { LiveApi } from '../../src/services/apiClient';
import { getEffectiveAvatar, PostItem, UserProfile } from '../../src/types/models';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { DumbbellLoadingIndicator } from '../../src/components/DumbbellLoadingIndicator';
import { withReadTimeout } from '../../src/utils/withReadTimeout';

const SORT_OPTIONS = ['Trending', 'Most Liked', 'Newest', 'Verified Coaches'] as const;
const GOAL_FILTERS = ['All Goals', 'Muscle Gain', 'Fat Loss', 'Strength', 'Endurance'] as const;
const HISTORY_KEY = (uid: string) => `beyounge_search_history_${uid || 'default'}`;

export default function ExploreScreen() {
  const { user } = useAuth();
  return <ExploreContent key={user?.uid || 'signed-out'} />;
}

function ExploreContent() {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { showToast } = useToast();
  const uid = user?.uid;

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedSort, setSelectedSort] = useState<(typeof SORT_OPTIONS)[number]>('Trending');
  const [selectedGoal, setSelectedGoal] = useState<(typeof GOAL_FILTERS)[number]>('All Goals');
  const [resultTab, setResultTab] = useState<'athletes' | 'posts'>('athletes');
  const [recentQueries, setRecentQueries] = useState<string[]>([]);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const searchVersion = useRef(0);
  const historyVersion = useRef(0);
  const historyWrites = useRef<Promise<void>>(Promise.resolve());
  const recentRef = useRef<string[]>([]);

  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    const version = ++historyVersion.current;
    recentRef.current = [];
    AsyncStorage.getItem(HISTORY_KEY(user.uid))
      .then((raw) => {
        if (!active || version !== historyVersion.current) return;
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        const values = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 10) : [];
        recentRef.current = values;
        setRecentQueries(values);
      })
      .catch(() => {});
    return () => { active = false; historyVersion.current += 1; };
  }, [user?.uid]);

  const persistQuery = useCallback(
    async (q: string) => {
      const cleaned = q.trim();
      if (cleaned.length < 2 || !uid) return;
      historyVersion.current += 1;
      const next = [cleaned, ...recentRef.current.filter((x) => x.toLowerCase() !== cleaned.toLowerCase())].slice(0, 10);
      recentRef.current = next;
      setRecentQueries(next);
      historyWrites.current = historyWrites.current.catch(() => {}).then(() => AsyncStorage.setItem(HISTORY_KEY(uid), JSON.stringify(next)));
      await historyWrites.current.catch(() => showToast('Could not save recent searches on this device.', 'error'));
    },
    [uid, showToast]
  );

  const runSearch = useCallback(
    async (q: string, isRefresh = false) => {
      if (!user) return;
      const version = ++searchVersion.current;
      if (isRefresh) setRefreshing(true);
      setErrorMsg(null);
      try {
        const res = await withReadTimeout(LiveApi.searchExplore(q.trim()));
        if (version !== searchVersion.current) return;
        setUsers(res.users);
        setPosts(res.posts);
      } catch (err) {
        if (version === searchVersion.current) setErrorMsg(err instanceof Error ? err.message : 'Unable to search Explore');
      } finally {
        if (version === searchVersion.current) { setLoading(false); setRefreshing(false); }
      }
    },
    [user?.uid]
  );

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      void runSearch(query);
      if (query.trim().length >= 3) {
        void persistQuery(query);
      }
    }, 280);
    return () => { clearTimeout(timer); searchVersion.current += 1; };
  }, [query, user, runSearch, persistQuery]);

  const closeSearch = () => {
    setQuery('');
    setSearchOpen(false);
    Keyboard.dismiss();
  };

  const filteredUsers = useMemo(() => {
    let list = [...users];
    if (selectedGoal !== 'All Goals') {
      list = list.filter((u) =>
        (u.fitnessGoal || '').toLowerCase().includes(selectedGoal.toLowerCase())
      );
    }
    if (selectedSort === 'Verified Coaches') {
      list = list.filter((u) => (u.role || '').toLowerCase() === 'coach' || u.isVerified);
    } else if (selectedSort === 'Most Liked') {
      list.sort((a, b) => (b.followerCount || 0) - (a.followerCount || 0));
    } else if (selectedSort === 'Newest') {
      list.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    }
    return list;
  }, [users, selectedGoal, selectedSort]);

  const filteredPosts = useMemo(() => {
    let list = [...posts];
    if (selectedGoal !== 'All Goals') {
      const kw = selectedGoal.toLowerCase().split(' ')[0];
      list = list.filter(
        (p) =>
          (p.content || '').toLowerCase().includes(kw) ||
          (p.tags || '').toLowerCase().includes(kw)
      );
    }
    if (selectedSort === 'Most Liked') {
      list.sort((a, b) => b.likeCount - a.likeCount);
    } else if (selectedSort === 'Newest') {
      list.sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
    } else if (selectedSort === 'Verified Coaches') {
      list = list.filter((p) => p.authorVerified || (p.authorRole || '').toLowerCase() === 'coach');
    }
    return list;
  }, [posts, selectedGoal, selectedSort]);

  const featuredReels = useMemo(
    () => filteredPosts.filter((p) => p.postType === 'reel' || Boolean(p.videoUrl)),
    [filteredPosts]
  );

  const isHeaderSearchActive = searchOpen || query.length > 0;
  const filterHighlight = showFilters || selectedSort !== 'Trending' || selectedGoal !== 'All Goals';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Single-Line Native Android Explore Header (NO DashboardHeader clutter) */}
      {!isHeaderSearchActive ? (
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.kicker, { color: Palette.emerald }]}>DISCOVER & RANKINGS</Text>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Explore</Text>
          </View>
          <View style={styles.headerBtns}>
            <Pressable
              onPress={() => {
                setSearchOpen(true);
              }}
              style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              accessibilityLabel="Search Explore"
            >
              <Ionicons name="search" size={19} color={colors.text} />
            </Pressable>
            <Pressable
              onPress={() => setShowFilters((v) => !v)}
              style={[
                styles.circleBtn,
                {
                  backgroundColor: filterHighlight ? `${Palette.emerald}22` : colors.surface,
                  borderColor: filterHighlight ? Palette.emerald : colors.border,
                },
              ]}
              accessibilityLabel="Filter Explore"
            >
              <Ionicons
                name="options-outline"
                size={19}
                color={filterHighlight ? Palette.emerald : colors.text}
              />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.headerRow}>
          <Pressable
            onPress={closeSearch}
            style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="arrow-back" size={19} color={colors.text} />
          </Pressable>
          <View
            style={[
              styles.inlineSearch,
              {
                backgroundColor: colors.surface,
                borderColor: query ? Palette.emerald : colors.border,
              },
            ]}
          >
            <Ionicons name="search" size={17} color={Palette.emerald} />
            <TextInput
              autoFocus={searchOpen}
              value={query}
              onChangeText={setQuery}
              placeholder="Search athletes, coaches, workouts..."
              placeholderTextColor={colors.textTertiary}
              returnKeyType="search"
              onSubmitEditing={() => {
                void persistQuery(query);
              }}
              style={[styles.searchInput, { color: colors.text }]}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={17} color={colors.textSecondary} />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={() => setShowFilters((v) => !v)}
            style={[
              styles.circleBtn,
              {
                backgroundColor: filterHighlight ? `${Palette.emerald}22` : colors.surface,
                borderColor: filterHighlight ? Palette.emerald : colors.border,
              },
            ]}
          >
            <Ionicons
              name="options-outline"
              size={18}
              color={filterHighlight ? Palette.emerald : colors.text}
            />
          </Pressable>
        </View>
      )}

      {/* Expandable Sort & Goal Filters */}
      {showFilters && (
        <View style={[styles.filterDrawer, { borderBottomColor: colors.border }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {SORT_OPTIONS.map((opt) => {
              const active = selectedSort === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => setSelectedSort(opt)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? Palette.emerald : colors.surface,
                      borderColor: active ? Palette.emerald : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#FFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                    {opt}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {GOAL_FILTERS.map((g) => {
              const active = selectedGoal === g;
              return (
                <Pressable
                  key={g}
                  onPress={() => setSelectedGoal(g)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? `${Palette.secondary}22` : colors.fill,
                      borderColor: active ? Palette.secondary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? (isDark ? '#DDD6FE' : Palette.secondary) : colors.textSecondary,
                      fontSize: 11.5,
                      fontWeight: '700',
                    }}
                  >
                    {g}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => runSearch(query, true)}
            tintColor={Palette.emerald}
          />
        }
      >
        {/* Recent Searches when Search bar open with empty query */}
        {isHeaderSearchActive && query.trim().length === 0 && recentQueries.length > 0 && (
          <View style={{ gap: 8 }}>
            <View style={styles.recentHeader}>
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>
                RECENT SEARCHES
              </Text>
              <Pressable
                onPress={() => {
                  const version = ++historyVersion.current;
                  if (user?.uid) {
                    const uid = user.uid;
                    const previous = recentRef.current;
                    recentRef.current = [];
                    historyWrites.current = historyWrites.current.catch(() => {}).then(() => AsyncStorage.removeItem(HISTORY_KEY(uid)));
                    void historyWrites.current.then(() => {
                      if (historyVersion.current === version) { recentRef.current = []; setRecentQueries([]); }
                    }).catch(() => {
                      if (historyVersion.current === version) recentRef.current = previous;
                      showToast('Could not clear recent searches. Please try again.', 'error');
                    });
                  }
                }}
              >
                <Text style={{ color: Palette.red, fontSize: 11.5, fontWeight: '700' }}>Clear all</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {recentQueries.map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setQuery(item)}
                  style={[styles.recentChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Ionicons name="time-outline" size={13} color={Palette.emerald} />
                  <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '600' }}>{item}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Tabbed Search Mode (Athletes | Posts & Workouts) */}
        {isHeaderSearchActive && query.trim().length > 0 ? (
          <>
            <View style={[styles.resultTabs, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Pressable
                onPress={() => setResultTab('athletes')}
                style={[styles.resultTab, resultTab === 'athletes' && { backgroundColor: `${Palette.emerald}22` }]}
              >
                <Text style={{ color: resultTab === 'athletes' ? Palette.emerald : colors.textSecondary, fontWeight: '800', fontSize: 13 }}>
                  Athletes ({filteredUsers.length})
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setResultTab('posts')}
                style={[styles.resultTab, resultTab === 'posts' && { backgroundColor: `${Palette.emerald}22` }]}
              >
                <Text style={{ color: resultTab === 'posts' ? Palette.emerald : colors.textSecondary, fontWeight: '800', fontSize: 13 }}>
                  Posts & Workouts ({filteredPosts.length})
                </Text>
              </Pressable>
            </View>

            {resultTab === 'athletes' ? (
              filteredUsers.length === 0 ? (
                <GlassCard>
                  <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>
                    No athletes match &quot;{query}&quot;.
                  </Text>
                </GlassCard>
              ) : (
                filteredUsers.map((u) => {
                  const pts = Math.max(0, Math.round(u.fitnessScore ?? u.fitness_score ?? 0));
                  return (
                    <Pressable
                      key={u.uid}
                      onPress={() => router.push({ pathname: '/user/[uid]', params: { uid: u.uid } })}
                    >
                      <GlassCard style={styles.searchUserRow}>
                        <Image source={{ uri: getEffectiveAvatar(u) }} style={styles.searchAvatar} />
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14.5 }}>
                              {u.displayName || u.username}
                            </Text>
                            {u.isVerified && <Ionicons name="checkmark-circle" size={14} color="#2196F3" />}
                          </View>
                          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                            @{u.username} {u.fitnessGoal ? `• ${u.fitnessGoal}` : ''}
                          </Text>
                        </View>
                        <Text style={{ color: Palette.emerald, fontWeight: '800', fontSize: 12 }}>
                          {pts} pts
                        </Text>
                      </GlassCard>
                    </Pressable>
                  );
                })
              )
            ) : filteredPosts.length === 0 ? (
              <GlassCard>
                <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>
                  No posts match &quot;{query}&quot;.
                </Text>
              </GlassCard>
            ) : (
              <View style={styles.grid}>
                {filteredPosts.map((p) => (
                  <Pressable
                    key={String(p.id)}
                    style={[styles.gridItem, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    onPress={() => router.push({ pathname: '/post/[id]', params: { id: String(p.id) } })}
                  >
                    {p.imageUrl ? (
                      <Image source={{ uri: p.imageUrl }} style={styles.gridImage} />
                    ) : (
                      <View style={styles.textTile}>
                        <Text numberOfLines={4} style={[styles.tileCaption, { color: colors.text }]}>
                          {p.content}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                ))}
              </View>
            )}
          </>
        ) : loading && users.length === 0 && posts.length === 0 ? (
          <DumbbellLoadingIndicator label="Exploring Beyounge..." />
        ) : errorMsg ? (
          <GlassCard style={{ gap: 10 }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{errorMsg}</Text>
            <PrimaryButton title="Retry" onPress={() => runSearch(query, true)} />
          </GlassCard>
        ) : (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Featured Athletes & Coaches
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.userRow}>
              {filteredUsers.map((u) => {
                const pts = Math.max(0, Math.round(u.fitnessScore ?? u.fitness_score ?? 0));
                return (
                  <Pressable
                    key={u.uid}
                    onPress={() => router.push({ pathname: '/user/[uid]', params: { uid: u.uid } })}
                  >
                    <GlassCard style={styles.userCard}>
                      <Image source={{ uri: getEffectiveAvatar(u) }} style={styles.avatar} />
                      <Text numberOfLines={1} style={[styles.userName, { color: colors.text }]}>
                        {u.displayName || u.username}
                      </Text>
                      <Text numberOfLines={1} style={[styles.userHandle, { color: colors.textSecondary }]}>
                        @{u.username}
                      </Text>
                      <Text style={[styles.scoreTag, { color: Palette.emerald }]}>{pts} pts</Text>
                    </GlassCard>
                  </Pressable>
                );
              })}
            </ScrollView>

            {featuredReels.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Featured Reels</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.userRow}>
                  {featuredReels.slice(0, 8).map((r) => (
                    <Pressable
                      key={r.id}
                      onPress={() => router.push({ pathname: '/post/[id]', params: { id: r.id } })}
                      style={[styles.reelStripCard, { borderColor: colors.border }]}
                    >
                      {(r.coverImageUrl || r.imageUrl) ? (
                        <Image source={{ uri: r.coverImageUrl || r.imageUrl }} style={styles.gridImage} />
                      ) : null}
                      <View style={styles.reelPlayPill}>
                        <Ionicons name="play" size={12} color="#FFF" />
                        <Text style={{ color: '#FFF', fontSize: 10.5, fontWeight: '700' }}>{r.likeCount}</Text>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}

            <Text style={[styles.sectionTitle, { color: colors.text }]}>Trending Posts</Text>
            <View style={styles.grid}>
              {filteredPosts.map((p) => (
                <Pressable
                  key={String(p.id)}
                  style={[styles.gridItem, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  onPress={() => router.push({ pathname: '/post/[id]', params: { id: String(p.id) } })}
                >
                  {p.imageUrl ? (
                    <Image source={{ uri: p.imageUrl }} style={styles.gridImage} />
                  ) : (
                    <View style={styles.textTile}>
                      <Text numberOfLines={4} style={[styles.tileCaption, { color: colors.text }]}>
                        {p.content}
                      </Text>
                    </View>
                  )}
                </Pressable>
              ))}
            </View>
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
    gap: 8,
  },
  kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.9 },
  headerTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  headerBtns: { flexDirection: 'row', gap: 8 },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineSearch: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14 },
  filterDrawer: {
    paddingBottom: 10,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chipRow: { paddingHorizontal: 16, gap: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  content: { padding: 16, paddingBottom: 112, gap: 14 },
  recentHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  recentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  resultTabs: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  resultTab: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchUserRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  searchAvatar: { width: 44, height: 44, borderRadius: 22 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  userRow: { gap: 10, paddingRight: 16 },
  userCard: { width: 132, alignItems: 'center', paddingVertical: 14, gap: 4 },
  avatar: { width: 54, height: 54, borderRadius: 27, marginBottom: 4 },
  userName: { fontSize: 13, fontWeight: '700' },
  userHandle: { fontSize: 11 },
  scoreTag: { fontSize: 11, fontWeight: '800', marginTop: 2 },
  reelStripCard: {
    width: 112,
    height: 168,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    backgroundColor: '#0D0D14',
    position: 'relative',
  },
  reelPlayPill: {
    position: 'absolute',
    left: 7,
    bottom: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 9,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridItem: {
    width: '48.2%',
    height: 170,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
  },
  gridImage: { width: '100%', height: '100%' },
  textTile: { flex: 1, padding: 12, justifyContent: 'center' },
  tileCaption: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
});

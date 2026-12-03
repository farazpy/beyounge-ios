import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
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
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { Palette } from '../../src/theme/colors';
import { LiveApi } from '../../src/services/apiClient';
import { useToast } from '../../src/state/ToastContext';
import { CoachSummary, getEffectiveAvatar, PostItem, StoryItem } from '../../src/types/models';
import { DashboardHeader } from '../../src/components/DashboardHeader';
import { StoryBar } from '../../src/components/StoryBar';
import { SectionNavigation } from '../../src/components/SectionNavigation';
import { PostCard } from '../../src/components/PostCard';
import { PostShareBottomSheet } from '../../src/components/PostShareBottomSheet';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { DumbbellLoadingIndicator } from '../../src/components/DumbbellLoadingIndicator';
import { withReadTimeout } from '../../src/utils/withReadTimeout';

type FeedSortKey = 'following' | 'explore' | 'coaches';
type FeedSection = 'stories' | 'posts' | 'coaches';

const TRENDING_TOPICS = [
  { label: 'Trending', keyword: '', accent: Palette.secondary },
  { label: 'Strength', keyword: 'strength', accent: '#7C3AED' },
  { label: 'Cardio & HIIT', keyword: 'cardio', accent: Palette.secondary },
  { label: 'Meal Prep', keyword: 'meal', accent: '#4F46E5' },
  { label: 'Yoga & Mobility', keyword: 'yoga', accent: '#7C3AED' },
  { label: 'New PRs', keyword: 'pr', accent: Palette.secondary },
];

export default function DiscoverHomeScreen() {
  const { user } = useAuth();
  return <DiscoverHomeContent key={user?.uid || 'signed-out'} />;
}

function DiscoverHomeContent() {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const userId = user?.uid;
  const { showToast } = useToast();
  const router = useRouter();

  const [stories, setStories] = useState<StoryItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [coaches, setCoaches] = useState<CoachSummary[]>([]);
  const [sortBy, setSortBy] = useState<FeedSortKey>('explore');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [partialError, setPartialError] = useState<FeedSection[]>([]);
  const [retryingSections, setRetryingSections] = useState<FeedSection[]>([]);
  const [sharePost, setSharePost] = useState<PostItem | null>(null);
  const requestId = useRef(0);
  const sectionRequestIds = useRef<Record<FeedSection, number>>({ stories: 0, posts: 0, coaches: 0 });
  const pendingActions = useRef(new Set<string>());
  const hasPosts = useRef(posts.length > 0);

  useEffect(() => {
    hasPosts.current = posts.length > 0;
  }, [posts.length]);

  const loadFeed = useCallback(
    async (isRefresh = false) => {
      if (!userId) return;
      const currentRequest = ++requestId.current;
      const sectionRequests: Record<FeedSection, number> = {
        stories: ++sectionRequestIds.current.stories,
        posts: ++sectionRequestIds.current.posts,
        coaches: ++sectionRequestIds.current.coaches,
      };
      if (isRefresh) setRefreshing(true);
      else if (!hasPosts.current) setLoading(true);
      setErrorMsg(null);
      try {
        const [storiesData, postsData, coachData] = await Promise.allSettled([
          withReadTimeout(LiveApi.getStories()),
          withReadTimeout(LiveApi.getPostsFeed({ type: 'mixed', sort: sortBy, limit: 30 })),
          withReadTimeout(LiveApi.getCoaches()),
        ]);
        if (currentRequest !== requestId.current) return;
        const applySectionResult = <T,>(section: FeedSection, result: PromiseSettledResult<T>, apply: (value: T) => void) => {
          if (sectionRequestIds.current[section] !== sectionRequests[section]) return;
          if (result.status === 'fulfilled') {
            apply(result.value);
            setPartialError((prev) => prev.filter((item) => item !== section));
            if (section === 'posts') setErrorMsg(null);
          } else {
            setPartialError((prev) => prev.includes(section) ? prev : [...prev, section]);
            if (section === 'posts') setErrorMsg('Unable to refresh posts.');
          }
        };
        applySectionResult('stories', storiesData, setStories);
        applySectionResult('posts', postsData, setPosts);
        applySectionResult('coaches', coachData, setCoaches);
      } catch (err) {
        if (currentRequest !== requestId.current) return;
        const msg = err instanceof Error ? err.message : 'Unable to load Discover feed';
        setErrorMsg(msg);
      } finally {
        if (currentRequest === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [userId, sortBy]
  );

  useEffect(() => {
    if (userId) {
      // The async request owns loading/error state for this screen.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void loadFeed();
    }
    return () => { requestId.current += 1; };
  }, [userId, loadFeed]);

  const visiblePosts = useMemo(() => {
    if (!selectedTopic) return posts;
    const kw = selectedTopic.toLowerCase();
    return posts.filter(
      (p) =>
        (p.content || '').toLowerCase().includes(kw) ||
        (p.tags || '').toLowerCase().includes(kw)
    );
  }, [posts, selectedTopic]);

  const retrySection = useCallback(async (section: FeedSection) => {
    const sectionRequest = ++sectionRequestIds.current[section];
    const requestAtStart = requestId.current;
    setRetryingSections((prev) => prev.includes(section) ? prev : [...prev, section]);
    try {
      if (section === 'stories') {
        const value = await withReadTimeout(LiveApi.getStories());
        if (sectionRequestIds.current.stories !== sectionRequest) return;
        setStories(value);
      } else if (section === 'posts') {
        const value = await withReadTimeout(LiveApi.getPostsFeed({ type: 'mixed', sort: sortBy, limit: 30 }));
        if (sectionRequestIds.current.posts !== sectionRequest) return;
        setPosts(value);
        setErrorMsg(null);
      } else {
        const value = await withReadTimeout(LiveApi.getCoaches());
        if (sectionRequestIds.current.coaches !== sectionRequest) return;
        setCoaches(value);
      }
      setPartialError((prev) => prev.filter((item) => item !== section));
    } catch {
      if (sectionRequestIds.current[section] === sectionRequest) {
        setPartialError((prev) => prev.includes(section) ? prev : [...prev, section]);
        if (section === 'posts') setErrorMsg('Unable to refresh posts.');
      }
    } finally {
      if (sectionRequestIds.current[section] === sectionRequest || requestId.current !== requestAtStart) {
        setRetryingSections((prev) => prev.filter((item) => item !== section));
      }
    }
  }, [sortBy]);

  const handleToggleLike = async (post: PostItem) => {
    const key = `like:${post.id}`;
    if (pendingActions.current.has(key)) return;
    pendingActions.current.add(key);
    const nextLiked = !post.isLiked;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              isLiked: nextLiked,
              likeCount: Math.max(0, p.likeCount + (nextLiked ? 1 : -1)),
            }
          : p
      )
    );
    try {
      await LiveApi.setPostLike(post.id, nextLiked);
    } catch {
      setPosts((prev) => prev.map((p) => p.id === post.id ? { ...p, isLiked: post.isLiked, likeCount: post.likeCount } : p));
      showToast('Could not update like. Please try again.', 'error');
    } finally {
      pendingActions.current.delete(key);
    }
  };

  const handleToggleSave = async (post: PostItem) => {
    const key = `save:${post.id}`;
    if (pendingActions.current.has(key)) return;
    pendingActions.current.add(key);
    const nextSaved = !post.isSaved;
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, isSaved: nextSaved } : p))
    );
    try {
      await LiveApi.setPostSave(post.id, nextSaved);
      showToast(nextSaved ? 'Saved to bookmarks.' : 'Removed from bookmarks.', 'info');
    } catch {
      setPosts((prev) => prev.map((p) => p.id === post.id ? { ...p, isSaved: post.isSaved } : p));
      showToast('Could not update bookmark. Please try again.', 'error');
    } finally {
      pendingActions.current.delete(key);
    }
  };

  const handleFollow = async (post: PostItem) => {
    const key = `follow:${post.userId}`;
    if (!post.userId || pendingActions.current.has(key)) return;
    pendingActions.current.add(key);
    try {
      let following = false;
      let requested = false;
      if (post.isFollowedByMe || post.isFollowRequestedByMe) {
        await LiveApi.unfollowUser(post.userId);
      } else {
        const result = await LiveApi.followUser(post.userId);
        following = result.status === 'following';
        requested = result.status === 'requested';
      }
      setPosts((items) => items.map((item) => item.userId === post.userId
        ? { ...item, isFollowedByMe: following, isFollowRequestedByMe: requested } : item));
    } catch {
      showToast('Could not update follow status. Please try again.', 'error');
    } finally {
      pendingActions.current.delete(key);
    }
  };

  const handleDeletePost = async (post: PostItem) => {
    const key = `delete:${post.id}`;
    if (pendingActions.current.has(key)) return;
    pendingActions.current.add(key);
    try {
      await LiveApi.deletePost(post.id);
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      showToast('Post deleted.', 'info');
    } catch {
      showToast('Unable to delete post.', 'error');
    } finally {
      pendingActions.current.delete(key);
    }
  };

  const submitReport = async (post: PostItem, reason: string) => {
    const key = `report:${post.id}`;
    if (pendingActions.current.has(key)) return;
    pendingActions.current.add(key);
    try {
      await LiveApi.reportPost(post.id, reason);
      showToast('Post reported for moderation.', 'success');
    } catch {
      showToast('Unable to report post. Please try again.', 'error');
    } finally {
      pendingActions.current.delete(key);
    }
  };

  const handleReport = (post: PostItem) => {
    Alert.alert('Report Post', 'Why are you reporting this post?', [
      {
        text: 'Spam or Misleading',
        onPress: () => { void submitReport(post, 'Spam'); },
      },
      {
        text: 'Inappropriate Content',
        onPress: () => { void submitReport(post, 'Inappropriate'); },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <DashboardHeader variant="discover" />

      {loading && posts.length === 0 ? (
        <View style={styles.center}>
          <DumbbellLoadingIndicator label="Loading Discover feed..." />
        </View>
      ) : (
        <FlatList
          data={visiblePosts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadFeed(true)}
              tintColor={Palette.emerald}
            />
          }
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 10 }}>
              {partialError.map((section) => (
                <Pressable
                  key={section}
                  accessibilityRole="button"
                  accessibilityLabel={retryingSections.includes(section) ? `Retrying ${section}` : `Retry ${section}`}
                  accessibilityState={{ disabled: retryingSections.includes(section), busy: retryingSections.includes(section) }}
                  disabled={retryingSections.includes(section)}
                  onPress={() => { void retrySection(section); }}
                  style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}
                >
                  <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
                    {retryingSections.includes(section) ? `Retrying ${section}…` : `Could not refresh ${section}. Tap to retry.`}
                  </Text>
                </Pressable>
              ))}
              <StoryBar
                stories={stories}
                onAddStory={() => router.push({ pathname: '/new-post', params: { mode: 'story' } })}
                onViewed={(sid) =>
                  setStories((prev) =>
                    prev.map((s) => (String(s.id) === sid ? { ...s, isViewed: true } : s))
                  )
                }
                onDeleted={(sid) =>
                  setStories((prev) => prev.filter((s) => String(s.id) !== sid))
                }
              />

              <SectionNavigation
                sections={[
                  { key: 'following', title: 'Following', icon: 'people-outline' },
                  { key: 'explore', title: 'Explore', icon: 'compass-outline' },
                  { key: 'coaches', title: 'Coaches', icon: 'ribbon-outline' },
                ]}
                selectedKey={sortBy}
                onSelect={(k) => setSortBy(k as FeedSortKey)}
              />

              {sortBy === 'explore' && (
                <>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {TRENDING_TOPICS.map((t) => {
                      const active = selectedTopic === t.keyword;
                      return (
                        <Pressable
                          key={t.label}
                          onPress={() =>
                            setSelectedTopic((prev) =>
                              prev === t.keyword ? '' : t.keyword
                            )
                          }
                          style={[
                            styles.topicChip,
                            {
                              backgroundColor: active
                                ? Palette.secondary + '20'
                                : isDark
                                ? '#10101A'
                                : '#FFFFFF',
                              borderColor: active ? Palette.secondary : colors.border,
                            },
                          ]}
                        >
                          <View style={[styles.topicDot, { backgroundColor: t.accent }]} />
                          <Text style={[styles.topicText, { color: colors.text }]}>{t.label}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {coaches.length > 0 && (
                    <GlassCard style={styles.coachStripCard}>
                      <View style={styles.coachHeader}>
                        <View style={styles.coachHeaderIcon}>
                          <Ionicons name="ribbon" size={17} color={Palette.secondary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.coachTitle, { color: colors.text }]}>
                            ⭐ Certified Coaches
                          </Text>
                          <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                            Learn, train & connect with verified experts
                          </Text>
                        </View>
                      </View>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 10, paddingTop: 10 }}
                      >
                        {coaches.slice(0, 8).map((c) => (
                          <Pressable
                            key={c.uid}
                            onPress={() =>
                              router.push({ pathname: '/coach/[id]', params: { id: c.uid } })
                            }
                            style={[
                              styles.miniCoachCard,
                              { backgroundColor: colors.surface, borderColor: colors.border },
                            ]}
                          >
                            <Image
                              source={{ uri: getEffectiveAvatar(c) }}
                              style={styles.miniCoachAvatar}
                            />
                            <Text numberOfLines={1} style={[styles.miniCoachName, { color: colors.text }]}>
                              {c.displayName || c.username}
                            </Text>
                            <Text numberOfLines={1} style={{ color: Palette.secondary, fontSize: 10, fontWeight: '700' }}>
                              {c.avgRating.toFixed(1)} ★
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    </GlassCard>
                  )}
                </>
              )}
            </View>
          }
          ListEmptyComponent={
            <GlassCard style={{ marginTop: 12, gap: 10 }}>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {errorMsg
                  ? 'Could not load Discover feed'
                  : sortBy === 'following'
                  ? 'Follow athletes to fill this feed'
                  : 'No posts found here yet'}
              </Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                {errorMsg ||
                  (sortBy === 'following'
                    ? 'Switch to Explore to discover top workouts & reels, or follow creators.'
                    : 'Share a PR, meal check-in, or training clip with the community.')}
              </Text>
              <PrimaryButton title="Refresh Feed" onPress={() => loadFeed(true)} />
            </GlassCard>
          }
          renderItem={({ item }) => (
            <PostCard
              post={item}
              onFollow={handleFollow}
              onLike={handleToggleLike}
              onSave={handleToggleSave}
              onShare={(p) => setSharePost(p)}
              onReport={handleReport}
              onDelete={handleDeletePost}
            />
          )}
        />
      )}

      <Pressable
        onPress={() => router.push('/new-post')}
        style={[styles.fab, { backgroundColor: Palette.secondary }]}
      >
        <Ionicons name="add" size={28} color="#FFF" />
      </Pressable>

      <PostShareBottomSheet
        post={sharePost}
        onClose={() => setSharePost(null)}
        onShared={(p) =>
          setPosts((prev) =>
            prev.map((x) => (x.id === p.id ? { ...x, shareCount: x.shareCount + 1 } : x))
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingHorizontal: 16, paddingBottom: 112 },
  topicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  topicDot: { width: 6, height: 6, borderRadius: 3 },
  topicText: { fontSize: 12, fontWeight: '600' },
  coachStripCard: { padding: 14 },
  coachHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  coachHeaderIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(139,92,246,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coachTitle: { fontSize: 15, fontWeight: '700' },
  miniCoachCard: {
    width: 118,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  miniCoachAvatar: { width: 46, height: 46, borderRadius: 23, marginBottom: 2 },
  miniCoachName: { fontSize: 12, fontWeight: '700' },
  emptyTitle: { fontSize: 17, fontWeight: '800', marginBottom: 4 },
  emptySub: { fontSize: 13, lineHeight: 19 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 96,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.38,
    shadowRadius: 10,
    elevation: 8,
  },
});

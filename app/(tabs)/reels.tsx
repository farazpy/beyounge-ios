import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Dimensions,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { Palette } from '../../src/theme/colors';
import { LiveApi } from '../../src/services/apiClient';
import { DEFAULT_MALE_AVATAR, PostItem } from '../../src/types/models';
import { DumbbellLoadingIndicator } from '../../src/components/DumbbellLoadingIndicator';
import { ExpoVideoPlayer } from '../../src/components/ExpoVideoPlayer';
import { PostShareBottomSheet } from '../../src/components/PostShareBottomSheet';
import { withReadTimeout } from '../../src/utils/withReadTimeout';

const { height: WINDOW_H } = Dimensions.get('window');

export default function ReelsScreen() {
  const { user } = useAuth();
  return <ReelsContent key={user?.uid || 'signed-out'} />;
}

function ReelsContent() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const pendingActions = useRef(new Set<string>());
  const requestVersion = useRef(0);
  const router = useRouter();
  const [reels, setReels] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [viewportH, setViewportH] = useState(WINDOW_H);
  const [sharePost, setSharePost] = useState<PostItem | null>(null);
  const [isFocused, setIsFocused] = useState(true);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => {
        setIsFocused(false);
      };
    }, [])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setIsAppActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  const loadReels = useCallback(async () => {
    if (!user) return;
    const version = ++requestVersion.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const items = await withReadTimeout(LiveApi.getPostsFeed({ type: 'reel', limit: 30 }));
      if (version === requestVersion.current) setReels(items);
    } catch (err) {
      if (version === requestVersion.current) setErrorMsg(err instanceof Error ? err.message : 'Unable to load Reels');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    if (user) {
      void loadReels();
    }
    return () => { requestVersion.current += 1; };
  }, [user, loadReels]);

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: Array<{ index?: number | null }> }) => {
      if (viewableItems[0]?.index !== null && viewableItems[0]?.index !== undefined) {
        setActiveIndex(viewableItems[0].index);
        setPaused(false);
      }
    }
  ).current;

  const toggleLike = async (post: PostItem) => {
    const key = `like:${post.id}`;
    if (pendingActions.current.has(key)) return;
    pendingActions.current.add(key);
    const next = !post.isLiked;
    setReels((prev) =>
      prev.map((r) =>
        r.id === post.id
          ? { ...r, isLiked: next, likeCount: Math.max(0, r.likeCount + (next ? 1 : -1)) }
          : r
      )
    );
    try {
      await LiveApi.setPostLike(post.id, next);
    } catch {
      setReels((prev) => prev.map((r) => r.id === post.id ? { ...r, isLiked: post.isLiked, likeCount: post.likeCount } : r));
      showToast('Could not update like. Please try again.', 'error');
    } finally {
      pendingActions.current.delete(key);
    }
  };

  const toggleSave = async (post: PostItem) => {
    const key = `save:${post.id}`;
    if (pendingActions.current.has(key)) return;
    pendingActions.current.add(key);
    const next = !post.isSaved;
    setReels((prev) => prev.map((r) => (r.id === post.id ? { ...r, isSaved: next } : r)));
    try {
      await LiveApi.setPostSave(post.id, next);
    } catch {
      setReels((prev) => prev.map((r) => r.id === post.id ? { ...r, isSaved: post.isSaved } : r));
      showToast('Could not update bookmark. Please try again.', 'error');
    } finally {
      pendingActions.current.delete(key);
    }
  };

  if (loading && reels.length === 0) {
    return (
      <View style={[styles.root, styles.center]}>
        <DumbbellLoadingIndicator label="Loading Reels..." />
      </View>
    );
  }

  return (
    <View
      style={styles.root}
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        if (h > 200 && Math.abs(h - viewportH) > 4) setViewportH(h);
      }}
    >
      <SafeAreaView style={styles.topOverlay} edges={['top']}>
        <Text style={styles.topTitle}>Reels</Text>
        <View style={styles.topActions}>
          <Pressable onPress={() => setMuted((v) => !v)} style={styles.topBtn}>
            <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={20} color="#FFF" />
          </Pressable>
          <Pressable
            onPress={() => router.push({ pathname: '/new-post', params: { mode: 'reel' } })}
            style={styles.topBtn}
          >
            <Ionicons name="videocam" size={20} color="#FFF" />
          </Pressable>
        </View>
      </SafeAreaView>

      {reels.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="film-outline" size={44} color="#9CA3AF" />
          <Text style={styles.emptyText}>
            {errorMsg || 'No Reels posted yet.'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              onPress={loadReels}
              style={[styles.uploadBtn, { backgroundColor: '#262638' }]}
            >
              <Text style={styles.uploadBtnText}>Retry</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push({ pathname: '/new-post', params: { mode: 'reel' } })}
              style={[styles.uploadBtn, { backgroundColor: Palette.purple }]}
            >
              <Text style={styles.uploadBtnText}>Upload Reel</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <FlatList
          data={reels}
          keyExtractor={(item) => item.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          windowSize={3}
          maxToRenderPerBatch={2}
          getItemLayout={(_, idx) => ({
            length: viewportH,
            offset: viewportH * idx,
            index: idx,
          })}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          onViewableItemsChanged={onViewableItemsChanged}
          renderItem={({ item, index }) => {
            const isNearActive = Math.abs(index - activeIndex) <= 1;
            const posterUri = item.coverImageUrl || item.imageUrl || DEFAULT_MALE_AVATAR;

            return (
              <Pressable
                onPress={() => {
                  if (index === activeIndex) setPaused((p) => !p);
                }}
                style={{ height: viewportH, width: '100%', backgroundColor: '#000' }}
              >
                {posterUri ? (
                  <Image
                    source={{ uri: posterUri }}
                    style={StyleSheet.absoluteFill}
                    resizeMode="cover"
                  />
                ) : null}

                {item.videoUrl && isNearActive ? (
                  <ExpoVideoPlayer
                    uri={item.videoUrl}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    nativeControls={false}
                    shouldPlay={isFocused && isAppActive && index === activeIndex && !paused}
                    isLooping
                    isMuted={muted || !isFocused || !isAppActive}
                  />
                ) : null}

                {paused && index === activeIndex && (
                  <View style={styles.pauseOverlay}>
                    <Ionicons name="play" size={52} color="rgba(255,255,255,0.85)" />
                  </View>
                )}

                <View style={styles.bottomOverlay}>
                  <View style={styles.metaCol}>
                    <Pressable
                      onPress={() =>
                        router.push({ pathname: '/user/[uid]', params: { uid: item.userId } })
                      }
                      style={styles.authorRow}
                    >
                      <Image
                        source={{ uri: item.authorPhoto || DEFAULT_MALE_AVATAR }}
                        style={styles.avatar}
                      />
                      <Text style={styles.username}>@{item.username}</Text>
                    </Pressable>
                    <Text numberOfLines={2} style={styles.caption}>
                      {item.content}
                    </Text>
                    {item.musicTrackTitle ? (
                      <Text numberOfLines={1} style={styles.music}>
                        ♫ {item.musicTrackTitle} · {item.musicTrackArtist}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.rail}>
                    <Pressable onPress={() => toggleLike(item)} style={styles.railBtn}>
                      <Ionicons
                        name={item.isLiked ? 'heart' : 'heart-outline'}
                        size={30}
                        color={item.isLiked ? Palette.red : '#FFF'}
                      />
                      <Text style={styles.railText}>{item.likeCount}</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => router.push({ pathname: '/post/[id]', params: { id: item.id } })}
                      style={styles.railBtn}
                    >
                      <Ionicons name="chatbubble-ellipses-outline" size={28} color="#FFF" />
                      <Text style={styles.railText}>{item.commentCount}</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setSharePost(item)}
                      style={styles.railBtn}
                    >
                      <Ionicons name="paper-plane-outline" size={26} color="#FFF" />
                      <Text style={styles.railText}>{item.shareCount}</Text>
                    </Pressable>

                    <Pressable onPress={() => toggleSave(item)} style={styles.railBtn}>
                      <Ionicons
                        name={item.isSaved ? 'bookmark' : 'bookmark-outline'}
                        size={26}
                        color={item.isSaved ? Palette.purpleLight : '#FFF'}
                      />
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
      <PostShareBottomSheet
        post={sharePost}
        onClose={() => setSharePost(null)}
        onShared={(p) =>
          setReels((prev) =>
            prev.map((r) => (r.id === p.id ? { ...r, shareCount: r.shareCount + 1 } : r))
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24 },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  topTitle: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  topActions: { flexDirection: 'row', gap: 10 },
  topBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { color: '#D1D5DB', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  uploadBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 14 },
  uploadBtnText: { color: '#FFF', fontWeight: '700' },
  pauseOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  bottomOverlay: {
    position: 'absolute',
    bottom: 98,
    left: 16,
    right: 14,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  metaCol: { flex: 1, paddingRight: 16, gap: 6 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: '#FFF' },
  username: { color: '#FFF', fontWeight: '800', fontSize: 15 },
  caption: { color: '#F3F4F6', fontSize: 14, lineHeight: 19 },
  music: { color: '#E9D5FF', fontSize: 12, fontWeight: '700' },
  rail: { alignItems: 'center', gap: 18 },
  railBtn: { alignItems: 'center', gap: 3 },
  railText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
});

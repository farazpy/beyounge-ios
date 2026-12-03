import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../state/AuthContext';
import { useToast } from '../state/ToastContext';
import { Palette } from '../theme/colors';
import { DEFAULT_MALE_AVATAR, PostItem } from '../types/models';

interface PostCardProps {
  post: PostItem;
  onLike: (post: PostItem) => void;
  onSave: (post: PostItem) => void;
  onShare: (post: PostItem) => void;
  onReport?: (post: PostItem) => void;
  onDelete?: (post: PostItem) => void;
  onFollow: (post: PostItem) => void;
}

function formatAndroidDate(timestamp: number): string {
  if (!timestamp) return '';
  const diffMin = Math.floor((Date.now() - timestamp) / 60000);
  if (diffMin < 60) {
    if (diffMin < 1) return 'Just now';
    if (diffMin <= 10) return `${diffMin}m ago`;
    return `${diffMin}min ago`;
  }
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function parseFitnessAttachment(tags: string, content: string): string | null {
  const combined = `${tags || ''}\n${content || ''}`;
  const match = combined.match(/FITNESS_DATA_V1::([^\n]+)|\[FITNESS_STATS[^\n]+\]/);
  if (!match) return null;
  return match[1] ? match[1].replace(/[{}"]/g, '').slice(0, 90) : 'Workout Metrics Logged';
}

export function PostCard({
  post,
  onLike,
  onSave,
  onShare,
  onReport,
  onDelete,
  onFollow,
}: PostCardProps) {
  const { colors, isDark } = useTheme();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [expanded, setExpanded] = useState(false);
  const isFollowed = Boolean(post.isFollowedByMe);
  const isRequested = Boolean(post.isFollowRequestedByMe);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const audioRef = useRef<AudioPlayer | null>(null);
  const lastTapRef = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Double-tap heart overlay animation
  const [heartAlpha] = useState(() => new Animated.Value(0));
  const [heartScale] = useState(() => new Animated.Value(0.3));

  useEffect(() => {
    return () => {
      if (tapTimer.current) clearTimeout(tapTimer.current);
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.remove();
        } catch {
          // ignore
        }
        audioRef.current = null;
      }
    };
  }, [post.id]);

  const isOwnPost = Boolean(profile?.uid && String(post.userId) === String(profile.uid));
  const dateLabel = useMemo(() => formatAndroidDate(post.timestamp), [post.timestamp]);

  const fitnessSummary = useMemo(
    () => parseFitnessAttachment(post.tags, post.content),
    [post.tags, post.content]
  );

  const cleanCaption = useMemo(() => {
    return (post.content || '')
      .replace(/FITNESS_DATA_V1::[^\n]+/g, '')
      .replace(/\[FITNESS_STATS[^\n]+\]/g, '')
      .trim();
  }, [post.content]);

  const triggerHeartPop = () => {
    heartScale.setValue(0.25);
    heartAlpha.setValue(1);
    Animated.sequence([
      Animated.spring(heartScale, {
        toValue: 1.25,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.timing(heartAlpha, {
        toValue: 0,
        duration: 280,
        delay: 180,
        useNativeDriver: true,
      }),
    ]).start();
    if (!post.isLiked) {
      onLike(post);
    }
  };

  const handleMediaTap = (isReel: boolean) => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      lastTapRef.current = 0;
      triggerHeartPop();
    } else {
      lastTapRef.current = now;
      if (isReel) {
        tapTimer.current = setTimeout(() => {
          if (lastTapRef.current === now) {
            router.push('/(tabs)/reels');
          }
        }, 290);
      }
    }
  };

  const toggleMusic = () => {
    if (!post.musicTrackUrl) return;
    if (isAudioPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsAudioPlaying(false);
      return;
    }
    if (audioRef.current) {
      audioRef.current.play();
      setIsAudioPlaying(true);
      return;
    }
    try {
      const player = createAudioPlayer(post.musicTrackUrl);
      audioRef.current = player;
      player.play();
      setIsAudioPlaying(true);
    } catch {
      try { audioRef.current?.remove(); } catch { /* already released */ }
      audioRef.current = null;
      setIsAudioPlaying(false);
      showToast('Could not play this track.', 'error');
    }
  };

  const renderHighlightedCaption = (text: string) => {
    const parts = text.split(/(#[a-zA-Z0-9_]+|@[a-zA-Z0-9_]+)/g);
    return (
      <Text
        numberOfLines={expanded ? undefined : 3}
        style={[styles.caption, { color: colors.text }]}
      >
        {parts.map((part, i) => {
          const isTag = part.startsWith('#') || part.startsWith('@');
          return (
            <Text
              key={i}
              style={isTag ? { color: Palette.secondary, fontWeight: '600' } : undefined}
            >
              {part}
            </Text>
          );
        })}
      </Text>
    );
  };

  const isReel = post.postType?.toLowerCase() === 'reel' && Boolean(post.videoUrl);
  const displayImg = post.coverImageUrl || post.imageUrl;

  return (
    <View
      style={[
        styles.surfaceCard,
        {
          backgroundColor: isDark ? '#10101A' : '#FFFFFF',
          borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
        },
      ]}
    >
      {/* 1. User Header */}
      <View style={styles.headerRow}>
        <Pressable
          style={styles.authorLeft}
          onPress={() => router.push({ pathname: '/user/[uid]', params: { uid: post.userId } })}
        >
          <Image
            source={{ uri: post.authorPhoto || DEFAULT_MALE_AVATAR }}
            style={[styles.avatar, { backgroundColor: colors.border }]}
          />
          <View style={{ flex: 1 }}>
            <View style={styles.nameRow}>
              <Text numberOfLines={1} style={[styles.displayName, { color: colors.text }]}>
                {post.displayName || post.username}
              </Text>
              {post.authorVerified && (
                <Ionicons name="checkmark-circle" size={16} color="#2196F3" />
              )}
            </View>
            <View style={styles.metaSubRow}>
              <Text style={styles.handleText}>@{post.username}</Text>
              {dateLabel ? (
                <>
                  <Text style={[styles.dot, { color: colors.textTertiary }]}>•</Text>
                  <Text style={[styles.dateText, { color: colors.textSecondary }]}>
                    {dateLabel}
                  </Text>
                </>
              ) : null}
            </View>
          </View>
        </Pressable>

        {isOwnPost ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Pressable
              onPress={() => router.push({ pathname: '/post/[id]', params: { id: post.id } })}
              style={styles.ownerIconBtn}
            >
              <Ionicons name="create-outline" size={19} color={Palette.secondary} />
            </Pressable>
            <Pressable
              onPress={() =>
                Alert.alert('Delete Post', 'Remove this post permanently?', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => onDelete?.(post),
                  },
                ])
              }
              style={styles.ownerIconBtn}
            >
              <Ionicons name="trash-outline" size={19} color={Palette.red} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => onFollow(post)}
            style={[
              styles.followPill,
              isFollowed
                ? {
                    backgroundColor: 'transparent',
                    borderWidth: 1,
                    borderColor: colors.border,
                  }
                : {
                    backgroundColor: Palette.secondary,
                  },
            ]}
          >
            <Text
              style={[
                styles.followPillText,
                { color: isFollowed ? colors.textSecondary : '#FFFFFF' },
              ]}
            >
              {isFollowed ? 'Following' : isRequested ? 'Requested' : 'Follow'}
            </Text>
          </Pressable>
        )}
      </View>

      {/* 2. Caption Above Media (matching Android HomeTab.kt) */}
      {cleanCaption ? (
        <View style={{ marginTop: 10 }}>
          {renderHighlightedCaption(cleanCaption)}
          {cleanCaption.length > 110 && (
            <Pressable onPress={() => setExpanded((v) => !v)}>
              <Text style={{ color: Palette.primary, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
                {expanded ? 'See less' : 'See more'}
              </Text>
            </Pressable>
          )}
        </View>
      ) : null}

      {/* 3. Interactive Music Chip */}
      {post.musicTrackTitle ? (
        <Pressable
          onPress={toggleMusic}
          style={[
            styles.musicChip,
            {
              backgroundColor: isAudioPlaying
                ? Palette.secondary + '24'
                : isDark
                ? 'rgba(255,255,255,0.06)'
                : '#F3F4F6',
              borderColor: isAudioPlaying ? Palette.secondary : 'transparent',
            },
          ]}
        >
          <Ionicons
            name={isAudioPlaying ? 'pause' : 'musical-note'}
            size={13}
            color={Palette.secondary}
          />
          <Text numberOfLines={1} style={[styles.musicTitle, { color: colors.text }]}>
            {post.musicTrackTitle}
            {post.musicTrackArtist ? ` • ${post.musicTrackArtist}` : ''}
          </Text>
          {post.musicTrackUrl ? (
            <Text style={styles.musicPlayLabel}>{isAudioPlaying ? 'Playing' : 'Play'}</Text>
          ) : null}
        </Pressable>
      ) : null}

      {/* 4. Media Container (9:16 Reel Preview OR 4:5 Photo) with Double-Tap Heart */}
      {isReel ? (
        <Pressable
          onPress={() => handleMediaTap(true)}
          style={[styles.mediaBox, styles.reelAspect, { borderColor: colors.border }]}
        >
          {displayImg ? (
            <Image source={{ uri: displayImg }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : null}
          <Ionicons name="play-circle-outline" size={62} color="rgba(255,255,255,0.88)" />
          <View style={styles.reelBadge}>
            <Text style={styles.reelBadgeText}>REEL</Text>
          </View>
          <AnimatedHeartOverlay alpha={heartAlpha} scale={heartScale} />
        </Pressable>
      ) : displayImg ? (
        <Pressable
          onPress={() => handleMediaTap(false)}
          style={[styles.mediaBox, styles.postAspect, { borderColor: colors.border }]}
        >
          <Image source={{ uri: displayImg }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          {fitnessSummary ? (
            <View style={styles.workoutBadge}>
              <Ionicons name="barbell" size={12} color={Palette.secondary} />
              <Text style={styles.workoutBadgeText}>Workout Attached</Text>
            </View>
          ) : null}
          <AnimatedHeartOverlay alpha={heartAlpha} scale={heartScale} />
        </Pressable>
      ) : null}

      {/* Workout Attachment Summary Card */}
      {fitnessSummary ? (
        <View
          style={[
            styles.fitnessBox,
            {
              backgroundColor: Palette.secondary + '14',
              borderColor: Palette.secondary + '40',
            },
          ]}
        >
          <Ionicons name="fitness-outline" size={16} color={Palette.secondary} />
          <Text numberOfLines={2} style={{ color: colors.text, fontSize: 12, flex: 1, fontWeight: '600' }}>
            {fitnessSummary}
          </Text>
        </View>
      ) : null}

      {/* 5. Hairline Divider */}
      <View
        style={[
          styles.divider,
          { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' },
        ]}
      />

      {/* 6. Android Action Row */}
      <View style={styles.actionsRow}>
        <Pressable onPress={() => onLike(post)} style={styles.actionPill}>
          <Ionicons
            name={post.isLiked ? 'heart' : 'heart-outline'}
            size={20}
            color={post.isLiked ? Palette.red : colors.textSecondary}
          />
          <Text style={[styles.actionCount, { color: colors.textSecondary }]}>
            {post.likeCount}
          </Text>
        </Pressable>

        {post.commentsEnabled !== false && (
          <Pressable
            onPress={() => router.push({ pathname: '/post/[id]', params: { id: post.id } })}
            style={styles.actionPill}
          >
            <Ionicons name="chatbubble-outline" size={19} color={colors.textSecondary} />
            <Text style={[styles.actionCount, { color: colors.textSecondary }]}>
              {post.commentCount}
            </Text>
          </Pressable>
        )}

        <Pressable onPress={() => onShare(post)} style={styles.actionPill}>
          <Ionicons name="share-social-outline" size={19} color={colors.textSecondary} />
          <Text style={[styles.actionCount, { color: colors.textSecondary }]}>
            {post.shareCount}
          </Text>
        </Pressable>

        <View style={{ flex: 1 }} />

        <Pressable onPress={() => onReport?.(post)} style={styles.iconActionBtn}>
          <Ionicons name="alert-circle-outline" size={18} color={colors.textTertiary} />
        </Pressable>

        <Pressable onPress={() => onSave(post)} style={styles.iconActionBtn}>
          <Ionicons
            name={post.isSaved ? 'bookmark' : 'bookmark-outline'}
            size={20}
            color={post.isSaved ? Palette.secondary : colors.textSecondary}
          />
        </Pressable>
      </View>
    </View>
  );
}

function AnimatedHeartOverlay({
  alpha,
  scale,
}: {
  alpha: Animated.Value;
  scale: Animated.Value;
}) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.heartOverlay,
        {
          opacity: alpha,
          transform: [{ scale }],
        },
      ]}
    >
      <Ionicons name="heart" size={74} color="#FF2D55" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  surfaceCard: {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  authorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  displayName: {
    fontSize: 15,
    fontWeight: '700',
  },
  metaSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  handleText: {
    color: Palette.secondary,
    fontSize: 11,
    fontWeight: '600',
  },
  dot: {
    fontSize: 11,
  },
  dateText: {
    fontSize: 11,
  },
  ownerIconBtn: {
    padding: 5,
  },
  followPill: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  caption: {
    fontSize: 14,
    lineHeight: 20,
  },
  musicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 8,
    maxWidth: '100%',
  },
  musicTitle: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  musicPlayLabel: {
    color: Palette.secondary,
    fontSize: 10,
    fontWeight: '800',
  },
  mediaBox: {
    marginTop: 12,
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    backgroundColor: '#0E0E14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postAspect: {
    aspectRatio: 4 / 5,
  },
  reelAspect: {
    aspectRatio: 9 / 16,
  },
  reelBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  reelBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
  },
  workoutBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderWidth: 1,
    borderColor: Palette.secondary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  workoutBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
  heartOverlay: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.28)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fitnessBox: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  divider: {
    height: 1,
    marginTop: 12,
    marginBottom: 8,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
  },
  actionCount: {
    fontSize: 13,
    fontWeight: '600',
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

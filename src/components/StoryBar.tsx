import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../state/AuthContext';
import { useToast } from '../state/ToastContext';
import { Palette } from '../theme/colors';
import { DEFAULT_MALE_AVATAR, StoryItem } from '../types/models';
import { LiveApi } from '../services/apiClient';
import { ExpoVideoPlayer } from './ExpoVideoPlayer';

interface StoryBarProps {
  stories: StoryItem[];
  onAddStory: () => void;
  onViewed?: (storyId: string) => void;
  onDeleted?: (storyId: string) => void;
}

interface StoryGroup {
  userId: string;
  username: string;
  displayName: string;
  authorPhoto: string;
  hasUnviewed: boolean;
  items: StoryItem[];
}

export function StoryBar({ stories, onAddStory, onViewed, onDeleted }: StoryBarProps) {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [groupIdx, setGroupIdx] = useState<number | null>(null);
  const [itemIdx, setItemIdx] = useState(0);
  const deletingStory = useRef(false);

  const groups = useMemo<StoryGroup[]>(() => {
    const map = new Map<string, StoryGroup>();
    for (const s of stories) {
      const uid = String(s.userId || s.username || s.id);
      const existing = map.get(uid);
      if (existing) {
        existing.items.push(s);
        if (!s.isViewed) existing.hasUnviewed = true;
      } else {
        map.set(uid, {
          userId: uid,
          username: s.username || 'athlete',
          displayName: s.displayName || s.username || 'Athlete',
          authorPhoto: s.authorPhoto || s.mediaUrl || DEFAULT_MALE_AVATAR,
          hasUnviewed: !Boolean(s.isViewed),
          items: [s],
        });
      }
    }
    return Array.from(map.values());
  }, [stories]);

  const activeGroup = groupIdx !== null ? groups[groupIdx] ?? null : null;
  const activeStory = activeGroup ? activeGroup.items[itemIdx] ?? activeGroup.items[0] : null;

  useEffect(() => {
    if (!activeStory) return;
    const sid = String(activeStory.id);
    let active = true;
    LiveApi.markStoryViewed(sid).then(() => { if (active) onViewed?.(sid); }).catch(() => {});
    return () => { active = false; };
  }, [activeStory?.id]);

  const goNext = () => {
    if (!activeGroup || groupIdx === null) return;
    if (itemIdx + 1 < activeGroup.items.length) {
      setItemIdx(itemIdx + 1);
    } else if (groupIdx + 1 < groups.length) {
      setGroupIdx(groupIdx + 1);
      setItemIdx(0);
    } else {
      setGroupIdx(null);
      setItemIdx(0);
    }
  };

  const goPrev = () => {
    if (!activeGroup || groupIdx === null) return;
    if (itemIdx > 0) {
      setItemIdx(itemIdx - 1);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx(groupIdx - 1);
      setItemIdx(Math.max(0, prevGroup.items.length - 1));
    }
  };

  const handleDeleteStory = () => {
    if (!activeStory) return;
    Alert.alert('Delete Story', 'Remove this story now?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (deletingStory.current) return;
          deletingStory.current = true;
          const sid = String(activeStory.id);
          try {
            await LiveApi.deleteStory(sid);
            onDeleted?.(sid);
            setGroupIdx(null);
            showToast('Story deleted.', 'info');
          } catch {
            showToast('Could not delete story. Please try again.', 'error');
          } finally {
            deletingStory.current = false;
          }
        },
      },
    ]);
  };

  const isOwner =
    activeStory && profile?.uid && String(activeStory.userId) === String(profile.uid);

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        <Pressable onPress={onAddStory} style={styles.item}>
          <View
            style={[
              styles.addCircle,
              { backgroundColor: Palette.purple + '18', borderColor: Palette.purple },
            ]}
          >
            <Ionicons name="add" size={26} color={Palette.purple} />
          </View>
          <Text numberOfLines={1} style={[styles.label, { color: colors.text }]}>
            Your Story
          </Text>
        </Pressable>

        {groups.map((grp, idx) => (
          <Pressable
            key={grp.userId}
            onPress={() => {
              setGroupIdx(idx);
              setItemIdx(0);
            }}
            style={styles.item}
          >
            <View
              style={[
                styles.ring,
                {
                  borderColor: grp.hasUnviewed ? Palette.purple : colors.border,
                },
              ]}
            >
              <Image source={{ uri: grp.authorPhoto }} style={styles.avatar} />
            </View>
            <Text numberOfLines={1} style={[styles.label, { color: colors.textSecondary }]}>
              {grp.username}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <Modal
        visible={Boolean(activeStory)}
        animationType="fade"
        transparent={false}
        onRequestClose={() => setGroupIdx(null)}
      >
        {activeStory && activeGroup && (
          <SafeAreaView style={styles.viewerRoot}>
            {/* Progress Segments */}
            <View style={styles.progressBarRow}>
              {activeGroup.items.map((st, i) => (
                <View
                  key={String(st.id)}
                  style={[
                    styles.progressSeg,
                    {
                      backgroundColor:
                        i <= itemIdx ? '#FFFFFF' : 'rgba(255,255,255,0.28)',
                    },
                  ]}
                />
              ))}
            </View>

            <View style={styles.viewerHeader}>
              <View style={styles.viewerAuthor}>
                <Image
                  source={{ uri: activeStory.authorPhoto || DEFAULT_MALE_AVATAR }}
                  style={styles.viewerAvatar}
                />
                <View>
                  <Text style={styles.viewerName}>{activeGroup.displayName}</Text>
                  {activeStory.musicTrackTitle ? (
                    <Text style={styles.viewerMusic}>♫ {activeStory.musicTrackTitle}</Text>
                  ) : null}
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {isOwner && (
                  <Pressable onPress={handleDeleteStory} style={styles.closeBtn}>
                    <Ionicons name="trash-outline" size={22} color={Palette.red} />
                  </Pressable>
                )}
                <Pressable onPress={() => setGroupIdx(null)} style={styles.closeBtn}>
                  <Ionicons name="close" size={26} color="#FFF" />
                </Pressable>
              </View>
            </View>

            <View style={styles.mediaStage}>
              {activeStory.mediaType === 'video' ? (
                <ExpoVideoPlayer
                  uri={activeStory.mediaUrl}
                  style={styles.fullMedia}
                  contentFit="contain"
                  nativeControls={false}
                  shouldPlay
                />
              ) : (
                <Image
                  source={{ uri: activeStory.mediaUrl }}
                  style={styles.fullMedia}
                  resizeMode="contain"
                />
              )}

              {/* Left / Right Invisible Tap Zones */}
              <View style={styles.tapZones}>
                <Pressable style={{ flex: 1 }} onPress={goPrev} />
                <Pressable style={{ flex: 2 }} onPress={goNext} />
              </View>

              {activeStory.caption ? (
                <View style={styles.captionOverlay}>
                  <Text style={styles.captionText}>{activeStory.caption}</Text>
                </View>
              ) : null}
            </View>
          </SafeAreaView>
        )}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 8, gap: 12, paddingRight: 16 },
  item: { width: 68, alignItems: 'center', gap: 5 },
  addCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2.5,
    padding: 2,
  },
  avatar: { width: '100%', height: '100%', borderRadius: 28 },
  label: { fontSize: 11, fontWeight: '600' },
  viewerRoot: { flex: 1, backgroundColor: '#000' },
  progressBarRow: {
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 12,
    paddingTop: 6,
  },
  progressSeg: { flex: 1, height: 3, borderRadius: 2 },
  viewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
  },
  viewerAuthor: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  viewerAvatar: { width: 38, height: 38, borderRadius: 19 },
  viewerName: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  viewerMusic: { color: '#D1D5DB', fontSize: 12 },
  closeBtn: { padding: 6 },
  mediaStage: { flex: 1, justifyContent: 'center' },
  fullMedia: { width: '100%', height: '100%' },
  tapZones: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
  },
  captionOverlay: {
    position: 'absolute',
    bottom: 36,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(0,0,0,0.65)',
    padding: 12,
    borderRadius: 14,
  },
  captionText: { color: '#FFF', fontSize: 15, textAlign: 'center', fontWeight: '600' },
});

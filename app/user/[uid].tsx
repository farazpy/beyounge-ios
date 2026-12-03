import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { LiveApi } from '../../src/services/apiClient';
import { PublicUserResponse, PostItem, getEffectiveAvatar } from '../../src/types/models';
import { Palette } from '../../src/theme/colors';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { DumbbellLoadingIndicator } from '../../src/components/DumbbellLoadingIndicator';
import { withReadTimeout } from '../../src/utils/withReadTimeout';

export default function PublicUserProfileScreen() {
  const { uid } = useLocalSearchParams<{ uid: string }>();
  const { user } = useAuth();
  return <PublicUserProfileContent key={`${user?.uid || 'signed-out'}:${uid || 'missing'}`} uid={uid} />;
}

function PublicUserProfileContent({ uid }: { uid?: string }) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();
  const [data, setData] = useState<PublicUserResponse | null>(null);
  const [userPosts, setUserPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [postsError, setPostsError] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const pending = useRef(false);
  const loadVersion = useRef(0);

  const load = useCallback(async () => {
    if (!uid) { setLoadError(true); setLoading(false); return; }
    const current = ++loadVersion.current;
    setLoading(true);
    try {
      const res = await withReadTimeout(LiveApi.getPublicUserProfile(uid));
      if (current !== loadVersion.current) return;
      setData(res);
      setLoadError(false);
      try {
        const posts = await withReadTimeout(LiveApi.getPostsFeed({ userId: res.profile.uid, limit: 30 }));
        if (current === loadVersion.current) { setUserPosts(posts); setPostsError(false); }
      } catch {
        if (current === loadVersion.current) setPostsError(true);
      }
    } catch {
      if (current === loadVersion.current) setLoadError(true);
    } finally {
      if (current === loadVersion.current) setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    // The async profile request owns this screen's loading and error state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => { loadVersion.current += 1; };
  }, [load]);

  const handleFollowToggle = async () => {
    if (!data || pending.current) return;
    pending.current = true;
    setActionPending(true);
    try {
      if (data.relationship.isFollowing || data.relationship.isRequested) {
        await LiveApi.unfollowUser(data.profile.uid);
      } else {
        await LiveApi.followUser(data.profile.uid);
      }
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally {
      pending.current = false;
      setActionPending(false);
    }
  };

  const handleBlock = async () => {
    if (!data || pending.current) return;
    pending.current = true;
    setActionPending(true);
    try {
      if (data.relationship.isBlocked) {
        await LiveApi.unblockUser(data.profile.uid);
        showToast('User unblocked', 'info');
      } else {
        await LiveApi.blockUser(data.profile.uid);
        showToast('User blocked', 'info');
      }
      await load();
    } catch {
      showToast('Unable to update block state', 'error');
    } finally {
      pending.current = false;
      setActionPending(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
          <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>
          @{data?.profile.username || 'athlete'}
        </Text>
        <Pressable onPress={handleBlock} disabled={!data || actionPending} accessibilityRole="button" accessibilityLabel={data?.relationship.isBlocked ? 'Unblock user' : 'Block user'} accessibilityState={{ disabled: !data || actionPending }}>
          <Ionicons name="ban-outline" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <DumbbellLoadingIndicator size={34} />
        </View>
      ) : data ? (
        <ScrollView contentContainerStyle={styles.content}>
          {loadError && <Pressable accessibilityRole="button" onPress={() => { void load(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.text }}>Could not refresh profile. Tap to retry.</Text></Pressable>}
          <GlassCard style={styles.card}>
            <View style={styles.row}>
              <Image
                source={{ uri: getEffectiveAvatar(data.profile) }}
                style={styles.avatar}
              />
              <View style={styles.stats}>
                <Stat label="Posts" val={data.stats.posts} />
                <Stat label="Followers" val={data.stats.followers} />
                <Stat label="Following" val={data.stats.following} />
              </View>
            </View>

            <Text style={[styles.name, { color: colors.text }]}>{data.profile.displayName}</Text>
            {Boolean(data.profile.bio) && (
              <Text style={[styles.bio, { color: colors.textSecondary }]}>{data.profile.bio}</Text>
            )}

            <View style={styles.actions}>
              <PrimaryButton
                title={
                  data.relationship.isFollowing
                    ? 'Following'
                    : data.relationship.isRequested
                    ? 'Requested'
                    : 'Follow'
                }
                onPress={handleFollowToggle}
                loading={actionPending}
                style={{ flex: 1 }}
              />
              <Pressable
                onPress={() => router.push(`/chat/${data.profile.uid}`)}
                style={[
                  styles.msgBtn,
                  { backgroundColor: colors.fill, borderColor: colors.border },
                ]}
              >
                <Ionicons name="chatbubble-outline" size={18} color={Palette.secondary} />
                <Text style={[styles.msgText, { color: colors.text }]}>Message</Text>
              </Pressable>
            </View>
          </GlassCard>

          <GlassCard style={{ marginTop: 12 }}>
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800', marginBottom: 8 }}>
              Posts & Reels ({userPosts.length})
            </Text>
            {postsError && <Pressable accessibilityRole="button" onPress={() => { void load(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary }}>Could not refresh posts. Tap to retry.</Text></Pressable>}
            {userPosts.length === 0 && !postsError ? (
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>No posts shared yet.</Text>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {userPosts.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id } })}
                    style={{
                      width: '31.5%',
                      height: 105,
                      borderRadius: 12,
                      overflow: 'hidden',
                      backgroundColor: colors.fill,
                      borderWidth: 1,
                      borderColor: colors.border,
                      justifyContent: 'center',
                      padding: p.imageUrl ? 0 : 8,
                    }}
                  >
                    {p.imageUrl ? (
                      <Image source={{ uri: p.imageUrl }} style={{ width: '100%', height: '100%' }} />
                    ) : (
                      <Text numberOfLines={4} style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>
                        {p.content}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>
            )}
          </GlassCard>
        </ScrollView>
      ) : <View style={[styles.center, { padding: 24, gap: 16 }]}>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>This profile could not be loaded.</Text>
        {uid ? <PrimaryButton title="Try again" onPress={() => { void load(); }} /> : null}
      </View>}
    </SafeAreaView>
  );
}

function Stat({ label, val }: { label: string; val: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.statBox}>
      <Text style={[styles.statVal, { color: colors.text }]}>{val}</Text>
      <Text style={[styles.statLbl, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', width: 60 },
  backText: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 16, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16 },
  card: { padding: 18, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: { width: 72, height: 72, borderRadius: 36 },
  stats: { flex: 1, flexDirection: 'row', justifyContent: 'space-around' },
  statBox: { alignItems: 'center' },
  statVal: { fontSize: 18, fontWeight: '800' },
  statLbl: { fontSize: 12 },
  name: { fontSize: 19, fontWeight: '800', marginTop: 4 },
  bio: { fontSize: 13, lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  msgBtn: {
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  msgText: { fontSize: 14, fontWeight: '700' },
});

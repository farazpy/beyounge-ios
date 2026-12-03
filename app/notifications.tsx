import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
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
import { useTheme } from '../src/theme/ThemeContext';
import { useAuth } from '../src/state/AuthContext';
import { useToast } from '../src/state/ToastContext';
import { LiveApi } from '../src/services/apiClient';
import { Palette } from '../src/theme/colors';
import { ActivityRecord, DEFAULT_MALE_AVATAR, getEffectiveAvatar, UserProfile } from '../src/types/models';
import { GlassCard } from '../src/components/GlassCard';
import { DumbbellLoadingIndicator } from '../src/components/DumbbellLoadingIndicator';

function formatRelative(ts: number, now: number): string {
  if (!ts) return '';
  const diff = Math.max(0, now - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Request timed out')), 15000);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); }
    );
  });
}

function describeEvent(ev: ActivityRecord): { title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap; color: string } {
  const t = (ev.eventType || '').toUpperCase();
  const meta = ev.metadataObj || {};
  if (t.includes('WORKOUT')) {
    return {
      title: `Completed ${String(meta.title || 'Workout Session')}`,
      subtitle: meta.durationSeconds ? `${Math.max(1, Math.round(Number(meta.durationSeconds) / 60))} min logged` : 'Fitness milestone recorded',
      icon: 'barbell',
      color: Palette.secondary,
    };
  }
  if (t.includes('LIKE')) {
    return {
      title: 'Post engagement',
      subtitle: 'Liked a community post',
      icon: 'heart',
      color: Palette.red,
    };
  }
  if (t.includes('FOLLOW')) {
    return {
      title: 'Network update',
      subtitle: 'Connected with a Beyounge athlete',
      icon: 'person-add',
      color: Palette.emerald,
    };
  }
  if (t.includes('COACH')) {
    return {
      title: 'Coaching activity',
      subtitle: String(meta.summary || meta.focus || 'Updated coaching plan'),
      icon: 'ribbon',
      color: Palette.orange,
    };
  }
  return {
    title: t.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) || 'Activity',
    subtitle: 'Synced with Beyounge cloud',
    icon: 'notifications',
    color: Palette.emerald,
  };
}

/**
 * Notifications & Activity Center opened from the Discover Bell button (mirrors Android ActivityTab.kt).
 */
export default function NotificationsCenterScreen() {
  const { user } = useAuth();
  return <NotificationsCenterContent key={user?.uid || 'signed-out'} />;
}

function NotificationsCenterContent() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [requests, setRequests] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<ActivityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [referenceTime, setReferenceTime] = useState(0);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const pendingRef = useRef(new Set<string>());
  const loadVersion = useRef(0);
  const mounted = useRef(false);

  const uid = user?.uid;
  const load = useCallback(async () => {
    if (!uid) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const version = ++loadVersion.current;
    try {
      const [reqs, acts] = await Promise.allSettled([
        withTimeout(LiveApi.getFollowRequests()),
        withTimeout(LiveApi.getActivities()),
      ]);
      if (version !== loadVersion.current) return;
      setReferenceTime(Date.now());
      const errors: string[] = [];
      if (reqs.status === 'fulfilled') setRequests(reqs.value);
      else errors.push('follow requests');
      if (acts.status === 'fulfilled') {
        setLogs(acts.value.filter((a) => a.eventType !== 'VIEW_REELS_TAB'));
      } else errors.push('activity');
      setLoadErrors(errors);
    } catch {
      if (version === loadVersion.current) {
        setLoadErrors(['follow requests', 'activity']);
      }
    } finally {
      if (version === loadVersion.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [uid]);

  const refresh = () => {
    setRefreshing(true);
    void load();
  };

  useEffect(() => {
    mounted.current = true;
    // The async request owns loading and error state for this screen.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => { mounted.current = false; loadVersion.current += 1; };
  }, [load]);

  const handleRespond = async (followerId: string, accept: boolean) => {
    if (pendingRef.current.has(followerId)) return;
    pendingRef.current.add(followerId);
    setPendingIds(new Set(pendingRef.current));
    loadVersion.current += 1;
    try {
      await LiveApi.respondFollowRequest(followerId, accept);
      if (!mounted.current) return;
      setRequests((prev) => prev.filter((u) => u.uid !== followerId));
      showToast(accept ? 'Follow request accepted!' : 'Follow request declined.', 'success');
    } catch (err) {
      if (!mounted.current) return;
      showToast(err instanceof Error ? err.message : 'Unable to respond', 'error');
    } finally {
      pendingRef.current.delete(followerId);
      if (mounted.current) {
        setPendingIds(new Set(pendingRef.current));
        refresh();
      }
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Notifications & Activity</Text>
        <View style={{ width: 36 }} />
      </View>

      {loading && logs.length === 0 && requests.length === 0 ? (
        <View style={styles.center}>
          <DumbbellLoadingIndicator label="Loading notifications..." />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={Palette.emerald}
            />
          }
        >
          {loadErrors.length > 0 && (
            <GlassCard style={{ gap: 8 }}>
              <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
                Could not refresh {loadErrors.join(' and ')}. Showing available information.
              </Text>
              <Pressable accessibilityRole="button" onPress={refresh} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
                <Text style={{ color: Palette.emerald, fontWeight: '700' }}>Try again</Text>
              </Pressable>
            </GlassCard>
          )}
          {requests.length > 0 && (
            <GlassCard style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: Palette.emerald }]}>
                Follow Requests ({requests.length})
              </Text>
              {requests.map((u) => (
                <View key={u.uid} style={[styles.reqRow, { borderTopColor: colors.border }]}>
                  <Pressable
                    onPress={() => router.push({ pathname: '/user/[uid]', params: { uid: u.uid } })}
                    style={styles.reqUser}
                  >
                    <Image
                      source={{ uri: getEffectiveAvatar(u) || DEFAULT_MALE_AVATAR }}
                      style={styles.avatar}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.name, { color: colors.text }]}>
                        {u.displayName || u.username}
                      </Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                        @{u.username}
                      </Text>
                    </View>
                  </Pressable>
                  <View style={styles.reqActions}>
                    <Pressable
                      onPress={() => handleRespond(u.uid, true)}
                      disabled={pendingIds.has(u.uid)}
                      accessibilityRole="button"
                      accessibilityLabel={`Accept follow request from ${u.displayName || u.username}`}
                      accessibilityState={{ disabled: pendingIds.has(u.uid) }}
                      style={[styles.acceptBtn, { backgroundColor: Palette.emerald }]}
                    >
                      <Text style={styles.acceptText}>Accept</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleRespond(u.uid, false)}
                      disabled={pendingIds.has(u.uid)}
                      accessibilityRole="button"
                      accessibilityLabel={`Decline follow request from ${u.displayName || u.username}`}
                      accessibilityState={{ disabled: pendingIds.has(u.uid) }}
                      style={[styles.declineBtn, { borderColor: colors.border }]}
                    >
                      <Text style={{ color: colors.textSecondary, fontWeight: '700', fontSize: 12 }}>
                        Decline
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </GlassCard>
          )}

          <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
            RECENT ACTIVITY
          </Text>

          {logs.length === 0 && !loadErrors.includes('activity') ? (
            <GlassCard style={styles.emptyCard}>
              <Ionicons name="notifications-off-outline" size={34} color={colors.textTertiary} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No notifications yet</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13, textAlign: 'center' }}>
                Follow requests, likes, comments, and workout achievements will show up here.
              </Text>
            </GlassCard>
          ) : logs.length > 0 ? (
            <GlassCard style={{ paddingVertical: 6 }}>
              {logs.map((ev, idx) => {
                const desc = describeEvent(ev);
                return (
                  <View
                    key={ev.id || String(idx)}
                    style={[
                      styles.eventRow,
                      idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    ]}
                  >
                    <View style={[styles.eventIcon, { backgroundColor: `${desc.color}1C` }]}>
                      <Ionicons name={desc.icon} size={18} color={desc.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.eventTitle, { color: colors.text }]}>{desc.title}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 1 }}>
                        {desc.subtitle}
                      </Text>
                    </View>
                    <Text style={{ color: colors.textTertiary, fontSize: 11, fontWeight: '600' }}>
                      {formatRelative(Number(ev.timestamp || 0), referenceTime)}
                    </Text>
                  </View>
                );
              })}
            </GlassCard>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  sectionHeader: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, paddingHorizontal: 4 },
  reqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  reqUser: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  name: { fontSize: 14, fontWeight: '700' },
  reqActions: { flexDirection: 'row', gap: 6 },
  acceptBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  acceptText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  declineBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  eventIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventTitle: { fontSize: 14, fontWeight: '700' },
});

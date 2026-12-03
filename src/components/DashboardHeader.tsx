import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { TopLeftModeSelector } from './TopLeftModeSelector';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../state/AuthContext';
import { LiveApi } from '../services/apiClient';
import { Palette } from '../theme/colors';
import { withReadTimeout } from '../utils/withReadTimeout';

interface DashboardHeaderProps {
  /**
   * 'discover' -> HomeTab header: ModeSelector + Go Live + Notifications Bell + Direct Messages (NO Shop / NO Sparkles).
   * 'fitme'    -> LogTab header: ModeSelector + Briefing button + Goals button (NO Chat / NO Shop / NO Sparkles).
   * 'coach'    -> Coach Control Center header: ModeSelector + Refresh + Direct Messages.
   */
  variant?: 'discover' | 'fitme' | 'coach';
  onOpenReminders?: () => void;
  onRefreshCoach?: () => void;
  coachRefreshing?: boolean;
  rightExtra?: React.ReactNode;
}

/**
 * Landing-tab header mirroring Android HomeTab.kt / LogTab.kt / CoachControlCenterScreens.kt.
 * Inner tabs (Explore, Community, Diet, My Coach, Exercise, Profile) use their own clean headers.
 */
export function DashboardHeader({
  variant = 'discover',
  onOpenReminders,
  onRefreshCoach,
  coachRefreshing = false,
  rightExtra,
}: DashboardHeaderProps) {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasPendingRequests, setHasPendingRequests] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!user?.uid || variant === 'fitme') return;
    let mounted = true;

    withReadTimeout(LiveApi.getConversations())
      .then((convs) => {
        if (!mounted) return;
        const total = convs.reduce((sum, c) => sum + Number(c.unreadCount || 0), 0);
        setUnreadCount(total);
      })
      .catch(() => {});

    if (variant === 'discover') {
      withReadTimeout(LiveApi.getFollowRequests())
        .then((reqs) => { if (mounted) setHasPendingRequests(reqs.length > 0); })
        .catch(() => {});
    }

    return () => {
      mounted = false;
    };
  }, [user?.uid, variant]));

  return (
    <View style={styles.row}>
      <TopLeftModeSelector />

      <View style={styles.actions}>
        {rightExtra}

        {variant === 'discover' && (
          <>
            {/* Go Live */}
            <Pressable
              onPress={() => router.push('/live-setup')}
              style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              accessibilityLabel="Go Live"
            >
              <Ionicons name="tv-outline" size={18} color={Palette.emerald} />
            </Pressable>

            {/* Activity & Notifications Bell */}
            <Pressable
              onPress={() => router.push('/notifications')}
              style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              accessibilityRole="button"
              accessibilityLabel={hasPendingRequests ? 'Notifications and activity, pending follow requests' : 'Notifications and activity'}
            >
              <Ionicons name="notifications" size={18} color={colors.text} />
              {hasPendingRequests && (
                <View
                  style={[
                    styles.dotBadge,
                    {
                      backgroundColor: Palette.emerald,
                      borderColor: isDark ? '#000000' : '#FFFFFF',
                    },
                  ]}
                />
              )}
            </Pressable>

            {/* Direct Messages (ONLY on Discover Home & Coach Portal) */}
            <Pressable
              onPress={() => router.push('/messages')}
              style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              accessibilityRole="button"
              accessibilityLabel={unreadCount ? `Direct messages, ${unreadCount} unread` : 'Direct messages'}
            >
              <Ionicons name="chatbubble-ellipses" size={18} color={colors.text} />
              {unreadCount > 0 && (
                <View
                  style={[
                    styles.countBadge,
                    {
                      backgroundColor: Palette.emerald,
                      borderColor: colors.surface,
                    },
                  ]}
                >
                  <Text style={styles.countText}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Text>
                </View>
              )}
            </Pressable>
          </>
        )}

        {variant === 'fitme' && (
          <>
            {/* Briefing (headphones AI companion shortcut matching Android LogTab) */}
            <Pressable
              onPress={() => router.push('/ai-coach')}
              style={[
                styles.briefingPill,
                { backgroundColor: colors.primaryContainer, borderColor: `${Palette.secondary}55` },
              ]}
            >
              <Ionicons name="headset-outline" size={16} color={Palette.secondary} />
              <Text style={[styles.briefingText, { color: Palette.secondary }]}>Briefing</Text>
            </Pressable>

            {onOpenReminders && (
              <Pressable
                onPress={onOpenReminders}
                style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                accessibilityLabel="Goals & Reminders"
              >
                <Ionicons name="options-outline" size={18} color={colors.text} />
              </Pressable>
            )}
          </>
        )}

        {variant === 'coach' && (
          <>
            {onRefreshCoach && (
              <Pressable
                onPress={onRefreshCoach}
                disabled={coachRefreshing}
                style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Ionicons
                  name={coachRefreshing ? 'sync' : 'refresh'}
                  size={18}
                  color={colors.textSecondary}
                />
              </Pressable>
            )}
            <Pressable
              onPress={() => router.push('/messages')}
              style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Ionicons name="chatbubble-ellipses" size={18} color={colors.text} />
              {unreadCount > 0 && (
                <View
                  style={[
                    styles.countBadge,
                    { backgroundColor: Palette.secondary, borderColor: colors.surface },
                  ]}
                >
                  <Text style={styles.countText}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Text>
                </View>
              )}
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  briefingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 13,
    borderRadius: 19,
    borderWidth: 1,
  },
  briefingText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dotBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
  },
  countBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    borderWidth: 1.5,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
});

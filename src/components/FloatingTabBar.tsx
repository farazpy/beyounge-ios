import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAppMode } from '../state/ModeContext';
import { useAuth } from '../state/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import { Palette } from '../theme/colors';

interface TabSpec {
  routeName: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

const DISCOVER_TABS: TabSpec[] = [
  { routeName: 'home', label: 'Posts', icon: 'layers-outline', activeIcon: 'layers' },
  { routeName: 'reels', label: 'Reels', icon: 'play-circle-outline', activeIcon: 'play-circle' },
  { routeName: 'explore', label: 'Explore', icon: 'compass-outline', activeIcon: 'compass' },
  { routeName: 'community', label: 'Community', icon: 'people-outline', activeIcon: 'people' },
  { routeName: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
];

const FITME_MEMBER_TABS: TabSpec[] = [
  { routeName: 'tracker', label: 'Tracker', icon: 'flash-outline', activeIcon: 'flash' },
  { routeName: 'diet', label: 'Diet', icon: 'restaurant-outline', activeIcon: 'restaurant' },
  { routeName: 'coach', label: 'My Coach', icon: 'ribbon-outline', activeIcon: 'ribbon' },
  { routeName: 'activity', label: 'Exercise', icon: 'barbell-outline', activeIcon: 'barbell' },
  { routeName: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
];

const FITME_COACH_TABS: TabSpec[] = [
  { routeName: 'tracker', label: 'Home', icon: 'grid-outline', activeIcon: 'grid' },
  { routeName: 'diet', label: 'Athletes', icon: 'people-outline', activeIcon: 'people' },
  { routeName: 'coach', label: 'Schedule', icon: 'calendar-outline', activeIcon: 'calendar' },
  { routeName: 'activity', label: 'Earnings', icon: 'wallet-outline', activeIcon: 'wallet' },
  { routeName: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
];

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Floating 20dp rounded bottom nav pill with Mini Active Workout Banner
 * (mirrors Android DashboardScreen.kt lines 588-935: Emerald for Discover, Violet for FitMe).
 */
export function FloatingTabBar({
  state,
  navigateToTab,
  navigation,
}: {
  state: { index: number; routes: Array<{ key?: string; name: string }> };
  navigateToTab?: (routeKey: string) => void;
  navigation?: { navigate: (name: string) => void };
}) {
  const { appMode, activeWorkout } = useAppMode();
  const { profile } = useAuth();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [elapsedSec, setElapsedSec] = useState(0);

  const isCoach = (profile?.role || '').toLowerCase() === 'coach';
  const currentRouteName = state.routes[state.index]?.name ?? '';
  const isReelsActive = currentRouteName === 'reels';

  useEffect(() => {
    if (!activeWorkout) {
      setElapsedSec(0);
      return;
    }
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - activeWorkout.startedAt) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [activeWorkout]);

  const specs =
    appMode === 'DISCOVER'
      ? DISCOVER_TABS
      : isCoach
      ? FITME_COACH_TABS
      : FITME_MEMBER_TABS;

  const brandColor = appMode === 'DISCOVER' ? Palette.emerald : Palette.secondary;

  const handleNavigate = (routeName: string) => {
    Haptics.selectionAsync().catch(() => {});
    const targetRoute = state.routes.find((r) => r.name === routeName);
    if (navigateToTab && targetRoute?.key) {
      navigateToTab(targetRoute.key);
    } else if (navigation) {
      navigation.navigate(routeName);
    } else {
      router.navigate(`/(tabs)/${routeName}` as never);
    }
  };

  return (
    <View
      style={[
        styles.outer,
        {
          paddingBottom: Math.max(insets.bottom - 12, 4),
          backgroundColor: isReelsActive ? '#000000' : 'transparent',
        },
      ]}
      pointerEvents="box-none"
    >
      {activeWorkout && (
        <Pressable
          onPress={() => router.push('/workout-active')}
          style={[styles.workoutBanner, { backgroundColor: Palette.emerald }]}
        >
          <View style={styles.workoutLeft}>
            <Ionicons name="play-circle" size={22} color="#FFFFFF" />
            <View>
              <Text style={styles.workoutTitle}>{activeWorkout.title}</Text>
              <Text style={styles.workoutSub}>{formatDuration(elapsedSec)}</Text>
            </View>
          </View>
          <Text style={styles.expandLabel}>TAP TO EXPAND</Text>
        </Pressable>
      )}

      <View style={styles.pillMargin}>
        {isDark || isReelsActive ? (
          <LinearGradient
            colors={['#0E0E16', '#050508']}
            style={[styles.pill, { borderColor: `${brandColor}3D` }]}
          >
            <TabItems
              specs={specs}
              currentRouteName={currentRouteName}
              brandColor={brandColor}
              mutedColor="#9393A8"
              onPress={handleNavigate}
            />
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.pill,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                shadowColor: '#201F2D',
                shadowOpacity: 0.08,
                shadowRadius: 14,
                shadowOffset: { width: 0, height: 4 },
              },
            ]}
          >
            <TabItems
              specs={specs}
              currentRouteName={currentRouteName}
              brandColor={brandColor}
              mutedColor={colors.textSecondary}
              onPress={handleNavigate}
            />
          </View>
        )}
      </View>
    </View>
  );
}

function TabItems({
  specs,
  currentRouteName,
  brandColor,
  mutedColor,
  onPress,
}: {
  specs: TabSpec[];
  currentRouteName: string;
  brandColor: string;
  mutedColor: string;
  onPress: (routeName: string) => void;
}) {
  return (
    <View style={styles.row}>
      {specs.map((tab) => {
        const selected = tab.routeName === currentRouteName;
        const tint = selected ? brandColor : mutedColor;
        return (
          <Pressable
            key={tab.routeName}
            onPress={() => onPress(tab.routeName)}
            style={styles.item}
          >
            <View
              style={[
                styles.iconWrap,
                selected && { backgroundColor: `${brandColor}20` },
              ]}
            >
              <Ionicons
                name={selected ? tab.activeIcon : tab.icon}
                size={21}
                color={tint}
              />
            </View>
            <Text
              style={[
                styles.itemLabel,
                { color: tint, fontWeight: selected ? '700' : '500' },
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  workoutBanner: {
    marginHorizontal: 8,
    marginBottom: 4,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  workoutLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  workoutTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  workoutSub: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '600' },
  expandLabel: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  pillMargin: {
    paddingHorizontal: 8,
    paddingTop: 0,
  },
  pill: {
    height: 60,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 6,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconWrap: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  itemLabel: {
    fontSize: 10.5,
  },
});

import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/theme/ThemeContext';
import { useAuth } from '../src/state/AuthContext';
import { Palette } from '../src/theme/colors';
import { LiveApi } from '../src/services/apiClient';
import { UserAchievement } from '../src/types/models';
import { GlassCard } from '../src/components/GlassCard';
import { DumbbellLoadingIndicator } from '../src/components/DumbbellLoadingIndicator';
import { withReadTimeout } from '../src/utils/withReadTimeout';

export default function AchievementsScreen() {
  const { user } = useAuth();
  return <AchievementsContent key={user?.uid || 'signed-out'} />;
}

function AchievementsContent() {
  const { colors } = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<UserAchievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    // The fetch owns the initial loading/error transition.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError(false);
    withReadTimeout(LiveApi.getAchievements())
      .then((data) => { if (active) setItems(data); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  const totalXp = items
    .filter((i) => Boolean(i.isUnlocked))
    .reduce((sum, i) => sum + Number(i.xpReward || 0), 0);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.text }]}>Achievements</Text>
        <Text style={[styles.xpBadge, { color: Palette.purple }]}>{totalXp} XP</Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <DumbbellLoadingIndicator label="Loading milestones..." />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={{ color: colors.text, marginBottom: 16 }}>Could not load achievements.</Text>
          <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)} style={{ padding: 12 }}>
            <Text style={{ color: Palette.purple }}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <GlassCard>
              <Text style={[styles.empty, { color: colors.textSecondary }]}>
                Keep logging workouts, water, and meals to unlock Beyounge badges and XP!
              </Text>
            </GlassCard>
          }
          renderItem={({ item }) => {
            const unlocked = Boolean(item.isUnlocked);
            return (
              <GlassCard style={[styles.card, !unlocked && { opacity: 0.65 }]}>
                <View
                  style={[
                    styles.iconWrap,
                    { backgroundColor: unlocked ? Palette.orange + '22' : colors.border },
                  ]}
                >
                  <Ionicons
                    name={unlocked ? 'trophy' : 'lock-closed-outline'}
                    size={22}
                    color={unlocked ? Palette.orange : colors.textSecondary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.title, { color: colors.text }]}>
                    {item.title || item.achievementKey || 'Fitness Milestone'}
                  </Text>
                  <Text style={[styles.desc, { color: colors.textSecondary }]}>
                    {item.description || 'Awarded for consistent training and nutrition.'}
                  </Text>
                </View>
                <Text style={[styles.xp, { color: Palette.purple }]}>
                  +{item.xpReward || 50} XP
                </Text>
              </GlassCard>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 4 },
  topTitle: { fontSize: 17, fontWeight: '800' },
  xpBadge: { fontSize: 13, fontWeight: '800' },
  list: { padding: 16, gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontWeight: '700' },
  desc: { fontSize: 12, marginTop: 2 },
  xp: { fontSize: 13, fontWeight: '800' },
  empty: { fontSize: 14, textAlign: 'center', paddingVertical: 16 },
});

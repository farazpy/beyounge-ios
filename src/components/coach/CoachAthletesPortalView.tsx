import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { Palette } from '../../theme/colors';
import { LiveApi } from '../../services/apiClient';
import { CoachPortalOverview, DEFAULT_MALE_AVATAR } from '../../types/models';
import { GlassCard } from '../GlassCard';
import { DumbbellLoadingIndicator } from '../DumbbellLoadingIndicator';
import { withReadTimeout } from '../../utils/withReadTimeout';

export function CoachAthletesPortalView() {
  const { colors } = useTheme();
  const router = useRouter();
  const [clients, setClients] = useState<CoachPortalOverview['clients']>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    withReadTimeout(LiveApi.getCoachPortalOverview())
      .then((res) => { if (active) { setClients(res.clients); setError(false); } })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  if (loading && clients.length === 0) {
    return (
      <View style={styles.center}>
        <DumbbellLoadingIndicator label="Loading Roster..." />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.title, { color: colors.text }]}>Assigned Athletes</Text>
      {loading ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary }}>Refreshing roster…</Text> : null}
      {error && (
        <GlassCard>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not load the roster.</Text>
          <Pressable accessibilityRole="button" onPress={() => { setLoading(true); setAttempt((n) => n + 1); }} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: Palette.purple, fontWeight: '700' }}>Try again</Text>
          </Pressable>
        </GlassCard>
      )}
      {!error && clients.length === 0 ? (
        <GlassCard>
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            Accept incoming coaching requests from Home to manage training & nutrition plans here.
          </Text>
        </GlassCard>
      ) : (
        clients.map((c) => (
          <Pressable
            key={c.id}
            onPress={() =>
              router.push({ pathname: '/coach-care/[memberId]', params: { memberId: c.memberId } })
            }
          >
            <GlassCard style={styles.row}>
              <Image
                source={{ uri: c.memberPhoto || DEFAULT_MALE_AVATAR }}
                style={styles.avatar}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: colors.text }]}>
                  {c.displayName || c.username || `Athlete #${c.memberId}`}
                </Text>
                <Text style={[styles.sub, { color: colors.textSecondary }]}>
                  {c.fitnessGoal || 'Custom Plan'} · Score {Math.round(c.fitness_score || 0)}
                </Text>
              </View>
              <Ionicons name="create-outline" size={20} color={Palette.purple} />
            </GlassCard>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { padding: 16, paddingBottom: 112, gap: 12 },
  title: { fontSize: 22, fontWeight: '800' },
  empty: { fontSize: 13, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23 },
  name: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 2 },
});

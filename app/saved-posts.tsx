import React, { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/theme/ThemeContext';
import { useAuth } from '../src/state/AuthContext';
import { LiveApi } from '../src/services/apiClient';
import { PostItem } from '../src/types/models';
import { GlassCard } from '../src/components/GlassCard';
import { DumbbellLoadingIndicator } from '../src/components/DumbbellLoadingIndicator';
import { withReadTimeout } from '../src/utils/withReadTimeout';

export default function SavedPostsScreen() {
  const { user } = useAuth();
  return <SavedPostsContent key={user?.uid || 'signed-out'} />;
}

function SavedPostsContent() {
  const { colors } = useTheme();
  const router = useRouter();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    withReadTimeout(LiveApi.getSavedPosts())
      .then((data) => { if (active) { setPosts(data); setError(false); } })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]));

  const retry = () => { if (posts.length === 0) setLoading(true); setAttempt((n) => n + 1); };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.text }]}>Saved Posts</Text>
        <View style={{ width: 28 }} />
      </View>

      {loading && posts.length === 0 ? (
        <View style={styles.center}>
          <DumbbellLoadingIndicator label="Loading bookmarks..." />
        </View>
      ) : error && posts.length === 0 ? (
        <View style={styles.center}>
          <Text style={{ color: colors.text, marginBottom: 16 }}>Could not load saved posts.</Text>
          <Pressable accessibilityRole="button" onPress={retry} style={{ padding: 12 }}>
            <Text style={{ color: colors.text }}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={posts}
          ListHeaderComponent={error ? <Pressable accessibilityRole="button" onPress={retry}><Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary, paddingVertical: 10 }}>Could not refresh saved posts. Tap to retry.</Text></Pressable> : undefined}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <GlassCard>
              <Text style={[styles.empty, { color: colors.textSecondary }]}>
                Bookmark posts from the Discover feed to find them quickly here.
              </Text>
            </GlassCard>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push({ pathname: '/post/[id]', params: { id: String(item.id) } })}
            >
              <GlassCard style={styles.card}>
                <Text style={[styles.author, { color: colors.text }]}>
                  @{item.username || 'athlete'}
                </Text>
                {item.imageUrl ? (
                  <Image source={{ uri: item.imageUrl }} style={styles.img} />
                ) : null}
                <Text numberOfLines={2} style={[styles.caption, { color: colors.textSecondary }]}>
                  {item.content}
                </Text>
              </GlassCard>
            </Pressable>
          )}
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
  list: { padding: 16, gap: 12 },
  card: { gap: 8 },
  author: { fontSize: 14, fontWeight: '700' },
  img: { width: '100%', height: 170, borderRadius: 12 },
  caption: { fontSize: 13 },
  empty: { fontSize: 14, textAlign: 'center', paddingVertical: 16 },
});

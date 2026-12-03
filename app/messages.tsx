import React, { useCallback, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/theme/ThemeContext';
import { Palette } from '../src/theme/colors';
import { LiveApi } from '../src/services/apiClient';
import { ConversationSummary, getEffectiveAvatar } from '../src/types/models';
import { GlassCard } from '../src/components/GlassCard';
import { DumbbellLoadingIndicator } from '../src/components/DumbbellLoadingIndicator';
import { withReadTimeout } from '../src/utils/withReadTimeout';
import { useAuth } from '../src/state/AuthContext';

export default function MessagesInboxScreen() {
  const { user } = useAuth();
  return <MessagesInboxContent key={user?.uid || 'signed-out'} />;
}

function MessagesInboxContent() {
  const { colors } = useTheme();
  const router = useRouter();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    const current = ++requestId.current;
    try {
      const list = await withReadTimeout(LiveApi.getConversations());
      if (current !== requestId.current) return;
      setConversations(list);
      setError(false);
    } catch {
      if (current === requestId.current) setError(true);
    } finally {
      if (current === requestId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    void load();
    return () => { requestId.current += 1; };
  }, [load]));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.text }]}>Direct Messages</Text>
        <View style={{ width: 28 }} />
      </View>

      {loading && conversations.length === 0 ? (
        <View style={styles.center}>
          <DumbbellLoadingIndicator label="Loading conversations..." />
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.partnerId}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load(true)}
              tintColor={Palette.purple}
            />
          }
          ListEmptyComponent={
            <GlassCard>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {error ? 'Could not load messages' : 'No messages yet'}
              </Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                {error ? 'Pull down to try again.' : 'Visit any athlete or coach profile in Explore or Community to start a conversation.'}
              </Text>
              {error ? <Pressable accessibilityRole="button" onPress={() => { void load(true); }}><Text style={{ color: Palette.purple, paddingVertical: 12 }}>Try again</Text></Pressable> : null}
            </GlassCard>
          }
          ListHeaderComponent={loading && conversations.length > 0 ? (
            <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary, padding: 12 }}>Refreshing conversations…</Text>
          ) : error && conversations.length > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => { void load(true); }} style={{ padding: 12 }}>
              <Text style={{ color: colors.text }}>Could not refresh messages. Tap to retry.</Text>
            </Pressable>
          ) : undefined}
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                router.push({ pathname: '/chat/[uid]', params: { uid: item.partnerId } })
              }
            >
              <GlassCard style={styles.row}>
                <Image
                  source={{ uri: getEffectiveAvatar(item.partner) }}
                  style={styles.avatar}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, { color: colors.text }]}>
                    {item.partner?.displayName || item.partner?.username || `Athlete #${item.partnerId}`}
                  </Text>
                  <Text numberOfLines={1} style={[styles.preview, { color: colors.textSecondary }]}>
                    {item.lastMessage}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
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
  list: { padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  name: { fontSize: 15, fontWeight: '700' },
  preview: { fontSize: 13, marginTop: 2 },
  emptyTitle: { fontSize: 16, fontWeight: '800', marginBottom: 4 },
  emptySub: { fontSize: 13, lineHeight: 19 },
});

import React, { useEffect, useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../state/AuthContext';
import { useToast } from '../state/ToastContext';
import { LiveApi } from '../services/apiClient';
import { getEffectiveAvatar, PostItem, UserProfile } from '../types/models';
import { Palette } from '../theme/colors';
import { withReadTimeout } from '../utils/withReadTimeout';

interface PostShareBottomSheetProps {
  post: PostItem | null;
  onClose: () => void;
  onShared?: (post: PostItem) => void;
}

export function PostShareBottomSheet(props: PostShareBottomSheetProps) {
  if (!props.post) return null;
  return <PostShareContent key={props.post.id} {...props} post={props.post} />;
}

function PostShareContent({
  post,
  onClose,
  onShared,
}: PostShareBottomSheetProps & { post: PostItem }) {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [following, setFollowing] = useState<UserProfile[]>([]);
  const [query, setQuery] = useState('');
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(new Set<string>());
  const sendAttempts = useRef(new Map<string, string>());

  useEffect(() => {
    if (!profile?.uid) return;
    let active = true;
    withReadTimeout(LiveApi.getFollowing(profile.uid))
      .then((items) => { if (active) setFollowing(items); })
      .catch(() => { if (active) { setFollowing([]); setLoadError(true); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [profile?.uid, attempt]);

  const filtered = following.filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.username || '').toLowerCase().includes(q) ||
      (u.displayName || '').toLowerCase().includes(q)
    );
  });

  const deepLink = `beyounge://post/${post.id}`;

  const handleSendInDm = async (target: UserProfile) => {
    const key = `${post.id}:${target.uid}`;
    if (pending.current.has(key)) return;
    pending.current.add(key);
    try {
      const messageId = sendAttempts.current.get(key) || Crypto.randomUUID();
      sendAttempts.current.set(key, messageId);
      await LiveApi.sendMessageTo(target.uid, {
        content: `Shared @${post.username}'s post: "${(post.content || '').slice(0, 80)}"\n${deepLink}`,
        mediaUrl: post.imageUrl || undefined,
        messageId,
      });
      sendAttempts.current.delete(key);
      await LiveApi.recordPostShare(post.id).catch(() => {});
      setSentIds((prev) => ({ ...prev, [target.uid]: true }));
      onShared?.(post);
      showToast(`Sent to @${target.username}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to share', 'error');
    } finally {
      pending.current.delete(key);
    }
  };

  const handleSystemShare = async () => {
    if (pending.current.has('system')) return;
    pending.current.add('system');
    try {
      const result = await Share.share({
        message: `${post.displayName || post.username} on Beyounge: ${post.content || ''}\n${deepLink}`,
      });
      if (result.action === Share.sharedAction) {
        await LiveApi.recordPostShare(post.id).catch(() => {});
        onShared?.(post);
        onClose();
      }
    } catch {
      showToast('Could not open the share sheet. Please try again.', 'error');
    } finally {
      pending.current.delete('system');
    }
  };

  const handleCopyLink = async () => {
    try {
      await Clipboard.setStringAsync(deepLink);
      showToast('Post link copied!', 'info');
      onClose();
    } catch {
      showToast('Could not copy the link. Please try again.', 'error');
    }
  };

  return (
    <Modal visible={Boolean(post)} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Share Post</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.quickActions}>
            <Pressable
              onPress={handleSystemShare}
              style={[styles.quickBtn, { backgroundColor: colors.fill, borderColor: colors.border }]}
            >
              <Ionicons name="share-outline" size={20} color={Palette.purple} />
              <Text style={[styles.quickText, { color: colors.text }]}>Share Externally</Text>
            </Pressable>
            <Pressable
              onPress={handleCopyLink}
              style={[styles.quickBtn, { backgroundColor: colors.fill, borderColor: colors.border }]}
            >
              <Ionicons name="link-outline" size={20} color={Palette.blue} />
              <Text style={[styles.quickText, { color: colors.text }]}>Copy Link</Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.searchRow,
              { backgroundColor: colors.background, borderColor: colors.border },
            ]}
          >
            <Ionicons name="search" size={16} color={colors.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Send via Beyounge DM..."
              placeholderTextColor={colors.textTertiary}
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>

          <FlatList
            data={filtered}
            keyExtractor={(u) => u.uid}
            ListEmptyComponent={
              <Pressable disabled={!loadError} accessibilityRole={loadError ? 'button' : undefined} onPress={() => { setLoading(true); setLoadError(false); setAttempt((value) => value + 1); }}>
                <Text accessibilityLiveRegion="polite" style={[styles.empty, { color: colors.textSecondary }]}>
                  {loading ? 'Loading people…' : loadError ? 'Could not load people. Tap to retry.' : query.trim() ? 'No matching people.' : 'Follow athletes in Explore or Community to share posts directly via DM.'}
                </Text>
              </Pressable>
            }
            renderItem={({ item }) => {
              const sent = Boolean(sentIds[item.uid]);
              return (
                <View style={[styles.userRow, { borderBottomColor: colors.border }]}>
                  <Image source={{ uri: getEffectiveAvatar(item) }} style={styles.avatar} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, { color: colors.text }]}>
                      {item.displayName || item.username}
                    </Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 12 }}>@{item.username}</Text>
                  </View>
                  <Pressable
                    onPress={() => handleSendInDm(item)}
                    disabled={sent}
                    style={[
                      styles.sendBtn,
                      { backgroundColor: sent ? colors.fill : Palette.purple },
                    ]}
                  >
                    <Text style={{ color: sent ? colors.textSecondary : '#FFF', fontWeight: '700', fontSize: 12 }}>
                      {sent ? 'Sent ✓' : 'Send'}
                    </Text>
                  </Pressable>
                </View>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    height: '68%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 17, fontWeight: '800' },
  quickActions: { flexDirection: 'row', gap: 10 },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  quickText: { fontSize: 13, fontWeight: '700' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontSize: 14 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  name: { fontSize: 14, fontWeight: '700' },
  sendBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10 },
  empty: { fontSize: 13, textAlign: 'center', paddingVertical: 20 },
});

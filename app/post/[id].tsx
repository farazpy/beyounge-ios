import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { LiveApi } from '../../src/services/apiClient';
import { containsProfanity } from '../../src/utils/profanityFilter';
import { DEFAULT_MALE_AVATAR, PostComment, PostItem } from '../../src/types/models';
import { Palette } from '../../src/theme/colors';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { DumbbellLoadingIndicator } from '../../src/components/DumbbellLoadingIndicator';
import { ExpoVideoPlayer } from '../../src/components/ExpoVideoPlayer';
import { PostShareBottomSheet } from '../../src/components/PostShareBottomSheet';
import { withReadTimeout } from '../../src/utils/withReadTimeout';
import { clearPendingRequestId, getPendingRequestId, PendingRequest } from '../../src/utils/requestId';

const REPORT_REASONS = ['Spam or Scam', 'Harassment', 'Inappropriate Content', 'Health Misinformation'];

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  return <PostDetailContent key={`${user?.uid || 'signed-out'}:${id || 'missing'}`} id={id} />;
}

function PostDetailContent({ id }: { id?: string }) {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [post, setPost] = useState<PostItem | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [commentsError, setCommentsError] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsAttempt, setCommentsAttempt] = useState(0);
  const commentsVersion = useRef(0);
  const [sending, setSending] = useState(false);
  const pendingActions = useRef(new Set<string>());
  const commentRequest = useRef<PendingRequest | null>(null);

  // Edit & Report & Share modals
  const [editOpen, setEditOpen] = useState(false);
  const [editCaption, setEditCaption] = useState('');
  const [editTags, setEditTags] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [shareTarget, setShareTarget] = useState<PostItem | null>(null);

  useEffect(() => {
    // Post loading/error state is owned by this request effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!id) { setLoading(false); setLoadError(true); return; }
    let active = true;
    setLoading(true);
    setLoadError(false);
    withReadTimeout(LiveApi.getPostById(id))
      .then((p) => {
        if (!active) return;
        setPost(p);
        setEditCaption(p.content || '');
        setEditTags(p.tags || '');
      })
      .catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, loadAttempt]);

  useEffect(() => {
    if (!id) return;
    const version = ++commentsVersion.current;
    withReadTimeout(LiveApi.getPostComments(id))
      .then((items) => { if (version === commentsVersion.current) { setComments(items); setCommentsError(false); } })
      .catch(() => { if (version === commentsVersion.current) setCommentsError(true); })
      .finally(() => { if (version === commentsVersion.current) setCommentsLoading(false); });
    return () => { commentsVersion.current += 1; };
  }, [id, commentsAttempt]);

  const handleSendComment = async () => {
    if (!id || post?.commentsEnabled === false || !commentText.trim() || pendingActions.current.has('comment')) return;
    if (containsProfanity(commentText)) {
      showToast('Please keep comments respectful (profanity blocked).', 'error');
      return;
    }
    const text = commentText;
    const content = text.trim();
    const requestId = getPendingRequestId(commentRequest, `${id}:${content}`);
    pendingActions.current.add('comment');
    setSending(true);
    try {
      const added = await LiveApi.addPostComment(id, content, requestId);
      clearPendingRequestId(commentRequest, requestId);
      commentsVersion.current += 1;
      setComments((prev) => [...prev, added]);
      setCommentsLoading(true);
      setCommentsAttempt((value) => value + 1);
      setCommentText((current) => current === text ? '' : current);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Comment failed', 'error');
    } finally {
      pendingActions.current.delete('comment');
      setSending(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!post || pendingActions.current.has('edit')) return;
    if (containsProfanity(editCaption) || containsProfanity(editTags)) {
      showToast('Caption contains blocked words.', 'error');
      return;
    }
    pendingActions.current.add('edit');
    setSavingEdit(true);
    try {
      await LiveApi.updatePost(post.id, {
        content: editCaption.trim(),
        privacy: post.privacy,
        tags: editTags.trim(),
      });
      setPost((prev) =>
        prev ? { ...prev, content: editCaption.trim(), tags: editTags.trim() } : prev
      );
      setEditOpen(false);
      showToast('Post updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update post', 'error');
    } finally {
      pendingActions.current.delete('edit');
      setSavingEdit(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!post || pendingActions.current.has('report')) return;
    pendingActions.current.add('report');
    try {
      await LiveApi.reportPost(post.id, reportReason, reportDetails.trim());
      setReportOpen(false);
      setReportDetails('');
      showToast('Post reported to moderation.', 'success');
    } catch {
      showToast('Could not report this post. Please try again.', 'error');
    } finally {
      pendingActions.current.delete('report');
    }
  };

  const handleDelete = () => {
    if (!post) return;
    Alert.alert('Delete Post', 'Remove this post permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (pendingActions.current.has('delete')) return;
          pendingActions.current.add('delete');
          try {
            await LiveApi.deletePost(post.id);
            showToast('Post deleted.', 'success');
            router.back();
          } catch {
            showToast('Could not delete this post. Please try again.', 'error');
          } finally {
            pendingActions.current.delete('delete');
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <View style={styles.center}>
          <DumbbellLoadingIndicator label="Loading post..." />
        </View>
      </SafeAreaView>
    );
  }

  if (loadError || !post) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <View style={[styles.center, { padding: 24, gap: 16 }]}>
          <Text style={{ color: colors.text, textAlign: 'center' }}>This post could not be loaded.</Text>
          {id ? <PrimaryButton title="Try again" onPress={() => setLoadAttempt((n) => n + 1)} /> : null}
          <PrimaryButton title="Go back" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const isOwner = post && profile?.uid && String(post.userId) === String(profile.uid);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={[styles.topTitle, { color: colors.text }]}>Post</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {isOwner ? (
              <>
                <Pressable onPress={() => setEditOpen(true)} style={styles.backBtn}>
                  <Ionicons name="create-outline" size={20} color={Palette.purple} />
                </Pressable>
                <Pressable onPress={handleDelete} style={styles.backBtn}>
                  <Ionicons name="trash-outline" size={20} color={Palette.red} />
                </Pressable>
              </>
            ) : (
              <Pressable onPress={() => setReportOpen(true)} style={styles.backBtn}>
                <Ionicons name="flag-outline" size={20} color={colors.textSecondary} />
              </Pressable>
            )}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {post && (
            <GlassCard>
              <Text style={[styles.author, { color: colors.text }]}>
                {post.displayName || post.username}
              </Text>
              {post.videoUrl ? (
                <View style={{ borderRadius: 14, overflow: 'hidden', marginBottom: 10 }}>
                  <ExpoVideoPlayer
                    uri={post.videoUrl}
                    style={styles.image}
                    contentFit="cover"
                    nativeControls
                    shouldPlay
                  />
                </View>
              ) : post.imageUrl ? (
                <Image source={{ uri: post.imageUrl }} style={styles.image} />
              ) : null}
              <Text style={[styles.body, { color: colors.text }]}>{post.content}</Text>
              {post.tags ? (
                <Text style={{ color: Palette.purple, fontSize: 12, fontWeight: '600', marginTop: 4 }}>
                  {post.tags}
                </Text>
              ) : null}

              <View style={[styles.actionRow, { borderTopColor: colors.border }]}>
                <Pressable
                  onPress={async () => {
                    if (pendingActions.current.has('like')) return;
                    pendingActions.current.add('like');
                    const next = !post.isLiked;
                    setPost((p) =>
                      p ? { ...p, isLiked: next, likeCount: Math.max(0, p.likeCount + (next ? 1 : -1)) } : p
                    );
                    try {
                      await LiveApi.setPostLike(post.id, next);
                    } catch {
                      setPost((p) => p ? { ...p, isLiked: post.isLiked, likeCount: post.likeCount } : p);
                      showToast('Could not update like. Please try again.', 'error');
                    } finally {
                      pendingActions.current.delete('like');
                    }
                  }}
                  style={styles.actBtn}
                >
                  <Ionicons
                    name={post.isLiked ? 'heart' : 'heart-outline'}
                    size={21}
                    color={post.isLiked ? Palette.red : colors.textSecondary}
                  />
                  <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>
                    {post.likeCount}
                  </Text>
                </Pressable>

                <Pressable onPress={() => setShareTarget(post)} style={styles.actBtn}>
                  <Ionicons name="paper-plane-outline" size={20} color={colors.textSecondary} />
                  <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>
                    {post.shareCount}
                  </Text>
                </Pressable>

                <View style={{ flex: 1 }} />

                <Pressable
                  onPress={async () => {
                    if (pendingActions.current.has('save')) return;
                    pendingActions.current.add('save');
                    const next = !post.isSaved;
                    setPost((p) => (p ? { ...p, isSaved: next } : p));
                    try {
                      await LiveApi.setPostSave(post.id, next);
                    } catch {
                      setPost((p) => p ? { ...p, isSaved: post.isSaved } : p);
                      showToast('Could not update bookmark. Please try again.', 'error');
                    } finally {
                      pendingActions.current.delete('save');
                    }
                  }}
                >
                  <Ionicons
                    name={post.isSaved ? 'bookmark' : 'bookmark-outline'}
                    size={21}
                    color={post.isSaved ? Palette.purple : colors.textSecondary}
                  />
                </Pressable>
              </View>
            </GlassCard>
          )}

          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {commentsLoading ? 'Comments (loading…)' : commentsError ? 'Comments' : `Comments (${comments.length})`}
          </Text>
          {commentsError && !commentsLoading ? <Pressable accessibilityRole="button" onPress={() => { setCommentsLoading(true); setCommentsAttempt((value) => value + 1); }}><Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary, paddingVertical: 8 }}>Could not load comments. Tap to retry.</Text></Pressable> : null}

          {comments.map((c) => (
            <View
              key={String(c.id)}
              style={[styles.commentRow, { borderColor: colors.border }]}
            >
              <Image
                source={{ uri: c.authorPhoto || DEFAULT_MALE_AVATAR }}
                style={styles.commentAvatar}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.commentAuthor, { color: colors.text }]}>
                  @{c.username || 'athlete'}
                </Text>
                <Text style={[styles.commentBody, { color: colors.textSecondary }]}>
                  {c.content}
                </Text>
              </View>
            </View>
          ))}
        </ScrollView>

        {post.commentsEnabled === false ? <Text style={{ color: colors.textSecondary, padding: 16 }}>Comments are disabled for this post.</Text> : <View
          style={[
            styles.composer,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          <TextInput
            value={commentText}
            onChangeText={setCommentText}
            placeholder="Write a comment..."
            placeholderTextColor={colors.textTertiary}
            style={[styles.commentInput, { color: colors.text }]}
          />
          <Pressable
            onPress={handleSendComment}
            disabled={sending || !commentText.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send comment"
            accessibilityState={{ disabled: sending || !commentText.trim(), busy: sending }}
            style={[styles.sendBtn, { backgroundColor: Palette.purple }]}
          >
            <Ionicons name="send" size={16} color="#FFF" />
          </Pressable>
        </View>}
      </KeyboardAvoidingView>

      {/* Edit Post Modal */}
      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Post</Text>
            <TextInput
              value={editCaption}
              editable={!savingEdit}
              onChangeText={setEditCaption}
              multiline
              style={[styles.modalArea, { color: colors.text, borderColor: colors.border }]}
            />
            <TextInput
              value={editTags}
              editable={!savingEdit}
              onChangeText={setEditTags}
              placeholder="#tags"
              placeholderTextColor={colors.textTertiary}
              style={[styles.modalInput, { color: colors.text, borderColor: colors.border }]}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PrimaryButton title="Cancel" onPress={() => setEditOpen(false)} style={{ flex: 1 }} />
              <PrimaryButton title="Save" onPress={handleSaveEdit} loading={savingEdit} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Report Post Modal */}
      <Modal visible={reportOpen} transparent animationType="slide" onRequestClose={() => setReportOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Report Post</Text>
            {REPORT_REASONS.map((r) => (
              <Pressable
                key={r}
                onPress={() => setReportReason(r)}
                style={[
                  styles.reasonRow,
                  {
                    borderColor: reportReason === r ? Palette.red : colors.border,
                    backgroundColor: reportReason === r ? Palette.red + '18' : colors.background,
                  },
                ]}
              >
                <Text style={{ color: colors.text, fontWeight: '700' }}>{r}</Text>
              </Pressable>
            ))}
            <TextInput
              value={reportDetails}
              onChangeText={setReportDetails}
              placeholder="Optional details..."
              placeholderTextColor={colors.textTertiary}
              style={[styles.modalInput, { color: colors.text, borderColor: colors.border }]}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PrimaryButton title="Cancel" onPress={() => setReportOpen(false)} style={{ flex: 1 }} />
              <PrimaryButton title="Submit Report" onPress={handleSubmitReport} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      <PostShareBottomSheet post={shareTarget} onClose={() => setShareTarget(null)} />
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
  content: { padding: 16, gap: 12 },
  author: { fontSize: 15, fontWeight: '800', marginBottom: 8 },
  image: { width: '100%', height: 260, borderRadius: 14, marginBottom: 10 },
  body: { fontSize: 15, lineHeight: 22 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginTop: 6 },
  commentRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  commentAvatar: { width: 32, height: 32, borderRadius: 16 },
  commentAuthor: { fontSize: 13, fontWeight: '700' },
  commentBody: { fontSize: 13, marginTop: 2 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  commentInput: { flex: 1, fontSize: 14, minHeight: 36 },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 20 },
  modalCard: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalArea: { minHeight: 90, borderWidth: 1, borderRadius: 12, padding: 10, textAlignVertical: 'top' },
  modalInput: { height: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 },
  reasonRow: { borderWidth: 1, borderRadius: 12, padding: 11 },
});

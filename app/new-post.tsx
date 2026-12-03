import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/theme/ThemeContext';
import { Palette } from '../src/theme/colors';
import { useToast } from '../src/state/ToastContext';
import { LiveApi } from '../src/services/apiClient';
import { DraftsStorage } from '../src/services/draftsStorage';
import { useAuth } from '../src/state/AuthContext';
import { pickAndUploadImage, pickVideoAsset, uploadFileToS3Presigned } from '../src/services/mediaUpload';
import { containsProfanity } from '../src/utils/profanityFilter';
import { MusicTrack, UserProfile } from '../src/types/models';
import { GlassCard } from '../src/components/GlassCard';
import { PrimaryButton } from '../src/components/PrimaryButton';
import { MusicPickerBottomSheet } from '../src/components/MusicPickerBottomSheet';
import { clearPendingRequestId, getPendingRequestId, PendingRequest } from '../src/utils/requestId';

type ComposerMode = 'post' | 'reel' | 'story';

export default function NewPostScreen() {
  const params = useLocalSearchParams<{ mode?: ComposerMode; draftId?: string }>();
  const { user } = useAuth();
  const key = `${user?.uid || 'signed-out'}:${params.mode || 'post'}:${params.draftId || 'new'}`;
  return <NewPostContent key={key} />;
}

function NewPostContent() {
  const params = useLocalSearchParams<{ mode?: ComposerMode; draftId?: string }>();
  const { user, profile } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();

  const [mode, setMode] = useState<ComposerMode>(params.mode || 'post');
  const [draftId, setDraftId] = useState<string | undefined>(params.draftId);
  const [content, setContent] = useState('');
  const [tags, setTags] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'followers' | 'private'>('public');
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [musicTrack, setMusicTrack] = useState<MusicTrack | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [mentionSuggestions, setMentionSuggestions] = useState<UserProfile[]>([]);
  const [mentionQuery, setMentionQuery] = useState('');
  const [draftLoading, setDraftLoading] = useState(Boolean(params.draftId));
  const [draftError, setDraftError] = useState(false);
  const [draftAttempt, setDraftAttempt] = useState(0);
  const [savingDraft, setSavingDraft] = useState(false);
  const savePending = useRef(false);
  const publishPending = useRef(false);
  const postRequest = useRef<PendingRequest | null>(null);
  const storyRequest = useRef<PendingRequest | null>(null);
  const uploadPending = useRef(false);
  const formDisabled = draftLoading || draftError || savingDraft || submitting;

  useEffect(() => {
    if (!params.draftId || !user?.uid) return;
    let active = true;
    DraftsStorage.list(user.uid)
      .then((list) => {
        if (!active) return;
        const found = list.find((d) => d.id === params.draftId);
        if (!found) { setDraftError(true); return; }
        setDraftError(false);
        setDraftId(found.id);
        setMode(found.mode);
        setContent(found.content);
        setTags(found.tags);
        setPrivacy(found.privacy);
        setCommentsEnabled(found.commentsEnabled);
        setImageUrl(found.imageUrl);
        setVideoUrl(found.videoUrl);
        setMusicTrack(found.musicTrack ?? null);
      })
      .catch(() => { if (active) setDraftError(true); })
      .finally(() => { if (active) setDraftLoading(false); });
    return () => { active = false; };
  }, [params.draftId, user?.uid, draftAttempt]);

  useEffect(() => {
    let active = true;
    const match = content.match(/@([a-zA-Z0-9_]{1,20})$/);
    if (!match) {
      return () => { active = false; };
    }
    const q = match[1];
    const t = setTimeout(() => {
      LiveApi.searchExplore(q)
        .then((res) => { if (active) { setMentionSuggestions(res.users.slice(0, 6)); setMentionQuery(q); } })
        .catch(() => { if (active) setMentionSuggestions([]); });
    }, 200);
    return () => { active = false; clearTimeout(t); };
  }, [content]);

  const insertMention = (username: string) => {
    setContent((prev) => prev.replace(/@([a-zA-Z0-9_]{1,20})$/, `@${username} `));
    setMentionSuggestions([]);
  };

  const handlePickPhoto = async () => {
    if (uploadPending.current || publishPending.current || savePending.current || draftLoading || draftError) return;
    uploadPending.current = true;
    setUploading(true);
    try {
      const url = await pickAndUploadImage({
        folder: mode === 'story' ? 'stories' : 'posts',
        aspect: mode === 'story' ? [9, 16] : [4, 5],
      });
      if (url) {
        setImageUrl(url);
        setVideoUrl('');
        showToast('Photo uploaded to IDrive E2.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo upload failed', 'error');
    } finally {
      uploadPending.current = false;
      setUploading(false);
    }
  };

  const handlePickVideo = async () => {
    if (uploadPending.current || publishPending.current || savePending.current || draftLoading || draftError) return;
    uploadPending.current = true;
    setUploading(true);
    try {
      const asset = await pickVideoAsset();
      if (!asset) return;
      const url = await uploadFileToS3Presigned(asset.uri, {
        folder: mode === 'story' ? 'stories' : 'reels',
        contentType: asset.contentType,
        ext: asset.ext,
      });
      setVideoUrl(url);
      setImageUrl('');
      showToast('Video uploaded to IDrive E2.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Video upload failed', 'error');
    } finally {
      uploadPending.current = false;
      setUploading(false);
    }
  };

  const handlePublish = async () => {
    if (publishPending.current || savePending.current || uploadPending.current || uploading || draftLoading || draftError) return;
    if (containsProfanity(content) || containsProfanity(tags)) {
      showToast('Please keep captions and tags respectful (profanity blocked).', 'error');
      return;
    }
    if (mode === 'story') {
      const mediaUrl = videoUrl || imageUrl;
      if (!mediaUrl) {
        showToast('Select a photo or video for your Story.', 'error');
        return;
      }
      publishPending.current = true;
      setSubmitting(true);
      const storyInput = {
        mediaUrl,
        mediaType: videoUrl ? 'video' as const : 'image' as const,
        caption: content.trim(),
        musicTrack,
      };
      const requestId = getPendingRequestId(storyRequest, JSON.stringify(storyInput));
      try {
        await LiveApi.createStory(storyInput, requestId);
        clearPendingRequestId(storyRequest, requestId);
        if (draftId && user?.uid) {
          try {
            await DraftsStorage.remove(user.uid, draftId);
          } catch {
            showToast('Story published, but the local draft could not be removed.', 'error', true);
            router.replace('/(tabs)/home');
            return;
          }
        }
        showToast('Story published for 24h!', 'success');
        router.replace('/(tabs)/home');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Story upload failed', 'error');
      } finally {
        publishPending.current = false;
        setSubmitting(false);
      }
      return;
    }

    if (!content.trim() && !imageUrl && !videoUrl) {
      showToast('Add a caption or media first.', 'error');
      return;
    }
    if (mode === 'reel' && !videoUrl) {
      showToast('Select a video for your Reel.', 'error');
      return;
    }

    publishPending.current = true;
    setSubmitting(true);
    const postInput = {
      content: content.trim(),
      imageUrl,
      videoUrl,
      postType: mode,
      privacy,
      tags: tags.trim(),
      commentsEnabled,
      musicTrack,
    } as const;
    const requestId = getPendingRequestId(postRequest, JSON.stringify(postInput));
    try {
      await LiveApi.createPost(postInput, requestId);
      clearPendingRequestId(postRequest, requestId);
      if (draftId && user?.uid) {
        try {
          await DraftsStorage.remove(user.uid, draftId);
        } catch {
          showToast('Published, but the local draft could not be removed.', 'error', true);
          router.replace(mode === 'reel' ? '/(tabs)/reels' : '/(tabs)/home');
          return;
        }
      }
      showToast(mode === 'reel' ? 'Reel posted!' : 'Post published!', 'success');
      router.replace(mode === 'reel' ? '/(tabs)/reels' : '/(tabs)/home');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish', 'error');
    } finally {
      publishPending.current = false;
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.text }]}>Create</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {draftLoading && <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Loading draft…</Text>}
        {draftError && <GlassCard style={styles.card}>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>This draft could not be loaded. Your saved data was not changed.</Text>
          <PrimaryButton title="Try again" onPress={() => { setDraftLoading(true); setDraftAttempt((value) => value + 1); }} />
        </GlassCard>}
        <View style={styles.modeRow}>
          {(['post', 'reel', 'story'] as ComposerMode[]).map((m) => (
            <Pressable
              key={m}
              disabled={uploading || formDisabled}
              onPress={() => setMode(m)}
              style={[
                styles.modeChip,
                {
                  backgroundColor: mode === m ? Palette.purple : colors.surface,
                  borderColor: mode === m ? Palette.purple : colors.border,
                },
              ]}
            >
              <Text style={[styles.modeText, { color: mode === m ? '#FFF' : colors.text }]}>
                {m.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>

        <GlassCard style={styles.card}>
          <TextInput
            value={content}
            editable={!formDisabled}
            onChangeText={(value) => { setContent(value); setMentionSuggestions([]); }}
            placeholder={
              mode === 'story'
                ? 'Optional story caption...'
                : 'Share your training win, form check, or nutrition note...'
            }
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[styles.captionInput, { color: colors.text }]}
          />

          {mentionSuggestions.length > 0 && content.match(/@([a-zA-Z0-9_]{1,20})$/)?.[1] === mentionQuery && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {mentionSuggestions.map((u) => (
                <Pressable
                  key={u.uid}
                  disabled={formDisabled}
                  onPress={() => insertMention(u.username)}
                  style={{
                    backgroundColor: Palette.purple + '20',
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 99,
                  }}
                >
                  <Text style={{ color: Palette.purple, fontSize: 12, fontWeight: '700' }}>
                    @{u.username}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}

          {imageUrl ? (
            <Image source={{ uri: imageUrl }} style={styles.preview} />
          ) : videoUrl ? (
            <View style={[styles.videoReady, { backgroundColor: Palette.purple + '18' }]}>
              <Ionicons name="videocam" size={26} color={Palette.purple} />
              <Text style={[styles.videoReadyText, { color: colors.text }]}>
                Video uploaded & ready
              </Text>
            </View>
          ) : null}

          <View style={styles.mediaBtns}>
            <Pressable
              onPress={handlePickPhoto}
              disabled={uploading || formDisabled}
              style={[styles.mediaBtn, { borderColor: colors.border }]}
            >
              <Ionicons name="image-outline" size={20} color={Palette.purple} />
              <Text style={[styles.mediaBtnText, { color: colors.text }]}>
                {uploading ? 'Uploading...' : 'Photo'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handlePickVideo}
              disabled={uploading || formDisabled}
              style={[styles.mediaBtn, { borderColor: colors.border }]}
            >
              <Ionicons name="videocam-outline" size={20} color={Palette.blue} />
              <Text style={[styles.mediaBtnText, { color: colors.text }]}>Video</Text>
            </Pressable>

            <Pressable
              onPress={() => setMusicOpen(true)}
              disabled={formDisabled}
              style={[styles.mediaBtn, { borderColor: colors.border }]}
            >
              <Ionicons name="musical-notes-outline" size={20} color={Palette.orange} />
              <Text style={[styles.mediaBtnText, { color: colors.text }]}>
                {musicTrack ? 'Change' : 'Music'}
              </Text>
            </Pressable>
          </View>

          {musicTrack ? (
            <View style={[styles.musicSelected, { backgroundColor: Palette.purple + '16' }]}>
              <Text numberOfLines={1} style={[styles.musicText, { color: Palette.purple }]}>
                ♫ {musicTrack.title} · {musicTrack.artist}
              </Text>
              <Pressable onPress={() => setMusicTrack(null)} disabled={formDisabled}>
                <Ionicons name="close-circle" size={18} color={Palette.purple} />
              </Pressable>
            </View>
          ) : null}
        </GlassCard>

        {mode !== 'story' && (
          <GlassCard style={styles.card}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Tags (#hashtags)</Text>
            <TextInput
              value={tags}
              editable={!formDisabled}
              onChangeText={setTags}
              placeholder="#legday #hypertrophy #pr"
              placeholderTextColor={colors.textTertiary}
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
            />

            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 12 }]}>
              Privacy
            </Text>
            <View style={styles.modeRow}>
              {(['public', 'followers', 'private'] as const).map((p) => (
                <Pressable
                  key={p}
                  disabled={formDisabled}
                  onPress={() => setPrivacy(p)}
                  style={[
                    styles.modeChip,
                    {
                      backgroundColor: privacy === p ? Palette.purple + '22' : colors.background,
                      borderColor: privacy === p ? Palette.purple : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: privacy === p ? Palette.purple : colors.text, fontWeight: '700', fontSize: 12 }}>
                    {p.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: colors.text }]}>Allow comments</Text>
              <Switch value={commentsEnabled} onValueChange={setCommentsEnabled} disabled={formDisabled} />
            </View>
          </GlassCard>
        )}

        {(profile?.isPrivateAccount || (mode !== 'story' && privacy !== 'public')) ? (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary, fontSize: 12, lineHeight: 18 }}>
            Your audience setting limits visibility in Beyounge. Uploaded photos and videos currently use public links and can be viewed by anyone who has the link.
          </Text>
        ) : null}

        <PrimaryButton
          title={`Publish ${mode.charAt(0).toUpperCase() + mode.slice(1)}`}
          onPress={handlePublish}
          loading={submitting}
          disabled={uploading || formDisabled}
        />

        {mode !== 'story' && (
          <Pressable
            onPress={async () => {
              if (!user?.uid) return;
              if (savePending.current || publishPending.current || uploadPending.current || uploading || draftLoading || draftError) return;
              if (!content.trim() && !imageUrl && !videoUrl) {
                showToast('Add a caption or media before saving a draft.', 'info');
                return;
              }
              savePending.current = true;
              setSavingDraft(true);
              try {
              await DraftsStorage.save(user.uid, {
                id: draftId,
                mode,
                content: content.trim(),
                tags: tags.trim(),
                privacy,
                commentsEnabled,
                imageUrl,
                videoUrl,
                musicTrack,
              });
              showToast('Saved to Profile Drafts!', 'success');
              router.back();
              } catch {
                showToast('Could not save draft. Please try again.', 'error');
              } finally {
                savePending.current = false;
                setSavingDraft(false);
              }
            }}
            disabled={uploading || formDisabled}
            style={{
              height: 48,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surface,
            }}
          >
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
              {savingDraft ? 'Saving draft…' : 'Save as Draft'}
            </Text>
          </Pressable>
        )}
      </ScrollView>

      <MusicPickerBottomSheet
        visible={musicOpen}
        onClose={() => setMusicOpen(false)}
        onSelect={setMusicTrack}
      />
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
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 4 },
  topTitle: { fontSize: 17, fontWeight: '800' },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  modeText: { fontSize: 12, fontWeight: '800' },
  card: { gap: 10 },
  captionInput: { minHeight: 96, fontSize: 15, textAlignVertical: 'top' },
  preview: { width: '100%', height: 240, borderRadius: 14 },
  videoReady: {
    height: 90,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  videoReadyText: { fontWeight: '700', fontSize: 13 },
  mediaBtns: { flexDirection: 'row', gap: 8 },
  mediaBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
  },
  mediaBtnText: { fontSize: 13, fontWeight: '700' },
  musicSelected: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  musicText: { fontSize: 12, fontWeight: '700', flex: 1 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  switchLabel: { fontSize: 14, fontWeight: '600' },
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useToast } from '../../src/state/ToastContext';
import { LiveApi } from '../../src/services/apiClient';
import { pickAndUploadImage } from '../../src/services/mediaUpload';
import { containsProfanity } from '../../src/utils/profanityFilter';
import { DirectMessage, UserProfile } from '../../src/types/models';
import { Palette } from '../../src/theme/colors';
import { withReadTimeout } from '../../src/utils/withReadTimeout';
import { parseScheduledMeeting } from '../../src/utils/scheduledMeeting';

export default function ChatThreadScreen() {
  const { uid } = useLocalSearchParams<{ uid: string }>();
  const { user } = useAuth();
  return <ChatThreadContent key={`${user?.uid || 'signed-out'}:${uid || 'missing'}`} uid={uid} />;
}

function ChatThreadContent({ uid }: { uid?: string }) {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [partner, setPartner] = useState<UserProfile | null>(null);
  const [partnerLoading, setPartnerLoading] = useState(true);
  const [partnerError, setPartnerError] = useState(false);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  const [isFlagged, setIsFlagged] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [startingCall, setStartingCall] = useState(false);
  const [pendingImage, setPendingImage] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const uploadPending = useRef(false);
  const [threadError, setThreadError] = useState(false);
  const [loadingThread, setLoadingThread] = useState(true);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const olderPending = useRef(false);
  const olderLoaded = useRef(false);
  const threadRequest = useRef(0);
  const partnerRequest = useRef(0);
  const threadLoading = useRef(false);
  const sendPending = useRef(false);
  const sendAttempt = useRef<{ id: string; content: string; media: string } | null>(null);
  const callInviteAttempt = useRef<{ id: string; room: string } | null>(null);
  const callPending = useRef(false);
  const messageList = useRef<FlatList<DirectMessage>>(null);
  const scrollOnNextContent = useRef(true);

  const callRoom = uid && profile?.uid ? `call_${[profile.uid, uid].sort().join('_')}` : null;
  const cancelledMeetings = useMemo(() => new Set(messages.map((message) => parseScheduledMeeting(message.content || '')).filter((meeting) => meeting?.status === 'cancelled').map((meeting) => meeting!.id)), [messages]);

  const startCall = async () => {
    if (!uid || !callRoom || callPending.current) return;
    if (Constants.appOwnership === 'expo') {
      router.push({ pathname: '/video-call/[roomName]', params: { roomName: callRoom } });
      return;
    }
    callPending.current = true;
    setStartingCall(true);
    try {
      if (!callInviteAttempt.current || callInviteAttempt.current.room !== callRoom) {
        callInviteAttempt.current = { id: Crypto.randomUUID(), room: callRoom };
      }
      const invitation = await LiveApi.sendMessageTo(uid, {
        content: `[1:1 Video Call:${callRoom}]`,
        messageId: callInviteAttempt.current.id,
      });
      callInviteAttempt.current = null;
      threadRequest.current += 1;
      scrollOnNextContent.current = true;
      setLoadingThread(false);
      setMessages((prev) => prev.some((message) => message.id === invitation.id) ? prev : [...prev, invitation]);
      router.push({ pathname: '/video-call/[roomName]', params: { roomName: callRoom } });
    } catch {
      showToast('Could not send the call invitation. Please try again.', 'error');
    } finally {
      callPending.current = false;
      setStartingCall(false);
    }
  };

  const loadThread = useCallback(async () => {
    if (!uid || threadLoading.current) return;
    threadLoading.current = true;
    const request = ++threadRequest.current;
    try {
      const meta = await withReadTimeout(LiveApi.getChatMeta(uid));
      if (request !== threadRequest.current) return;
      setMessages((previous) => {
        if (!meta.messages.length) return [];
        const latestIds = new Set(meta.messages.map((item) => String(item.id)));
        const boundary = Number(meta.messages[0].timestamp);
        const older = previous.filter((item) => Number(item.timestamp) <= boundary && !latestIds.has(String(item.id)));
        return [...older, ...meta.messages];
      });
      if (!olderLoaded.current) setHasOlder(meta.hasMore);
      setIsMuted(meta.isMuted);
      setIsFlagged(meta.isFlagged);
      setThreadError(false);
    } catch {
      if (request === threadRequest.current) setThreadError(true);
    } finally {
      threadLoading.current = false;
      if (request === threadRequest.current) setLoadingThread(false);
    }
  }, [uid]);

  const loadPartner = useCallback(async () => {
    const request = ++partnerRequest.current;
    if (!uid) {
      setPartnerError(true);
      setPartnerLoading(false);
      return;
    }
    setPartnerLoading(true);
    try {
      const result = await withReadTimeout(LiveApi.getPublicUserProfile(uid));
      if (request !== partnerRequest.current) return;
      setPartner(result.profile);
      setPartnerError(false);
    } catch {
      if (request === partnerRequest.current) setPartnerError(true);
    } finally {
      if (request === partnerRequest.current) setPartnerLoading(false);
    }
  }, [uid]);

  const loadOlder = async () => {
    if (!uid || !hasOlder || olderPending.current || messages.length === 0) return;
    const first = messages[0];
    olderPending.current = true;
    setLoadingOlder(true);
    try {
      const page = await withReadTimeout(LiveApi.getChatMeta(uid, { timestamp: Number(first.timestamp), id: String(first.id) }));
      olderLoaded.current = true;
      setMessages((previous) => {
        const ids = new Set(previous.map((item) => String(item.id)));
        return [...page.messages.filter((item) => !ids.has(String(item.id))), ...previous];
      });
      setHasOlder(page.hasMore);
    } catch {
      showToast('Could not load older messages. Please try again.', 'error');
    } finally {
      olderPending.current = false;
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    // Profile loading and error state are owned by this async request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPartner();
    return () => { partnerRequest.current += 1; };
  }, [loadPartner]);

  useFocusEffect(useCallback(() => {
    if (!uid) return;
    if (AppState.currentState === 'active') void loadThread();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void loadThread(); }, 5000);
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void loadThread(); });
    return () => { clearInterval(timer); subscription.remove(); threadRequest.current += 1; };
  }, [uid, loadThread]));

  const handleSend = async (mediaUrl = pendingImage) => {
    if (!uid || sendPending.current || (!text.trim() && !mediaUrl)) return;
    if (text.trim() && containsProfanity(text)) {
      showToast('Please keep messages respectful.', 'error');
      return;
    }
    sendPending.current = true;
    setSending(true);
    const content = text.trim();
    try {
      if (!sendAttempt.current || sendAttempt.current.content !== content || sendAttempt.current.media !== mediaUrl) {
        sendAttempt.current = { id: Crypto.randomUUID(), content, media: mediaUrl };
      }
      const sent = await LiveApi.sendMessageTo(uid, {
        content,
        mediaUrl: mediaUrl || undefined,
        messageId: sendAttempt.current.id,
      });
      sendAttempt.current = null;
      threadRequest.current += 1;
      scrollOnNextContent.current = true;
      setLoadingThread(false);
      setMessages((prev) => prev.some((message) => message.id === sent.id) ? prev : [...prev, sent]);
      setText((current) => current === text ? '' : current);
      if (mediaUrl) setPendingImage((current) => current === mediaUrl ? '' : current);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send', 'error');
    } finally {
      sendPending.current = false;
      setSending(false);
    }
  };

  const handleSendImage = async () => {
    if (uploadPending.current || sendPending.current) return;
    uploadPending.current = true;
    setUploadingImage(true);
    try {
      const url = await pickAndUploadImage({ folder: 'dm-media', aspect: [4, 4] });
      if (url) setPendingImage(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image upload failed', 'error');
    } finally {
      uploadPending.current = false;
      setUploadingImage(false);
    }
  };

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
          <Text numberOfLines={1} style={[styles.topTitle, { color: colors.text }]}>
            {partner?.displayName || partner?.username || (partnerLoading ? 'Loading conversation…' : partnerError ? 'Unknown user' : 'Direct Message')}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable
              onPress={() => {
                if (!uid) return;
                Alert.alert('Chat Options', undefined, [
                  {
                    text: isMuted ? 'Unmute Notifications' : 'Mute Chat',
                    onPress: async () => {
                      const res = await LiveApi.setChatMuted(uid, !isMuted).catch(() => null);
                      if (res) {
                        setIsMuted(res.muted);
                        showToast(res.muted ? 'Chat muted.' : 'Chat unmuted.', 'info');
                      } else showToast('Could not change chat notifications. Please try again.', 'error');
                    },
                  },
                  {
                    text: isFlagged ? 'Reported' : 'Flag / Report Chat',
                    style: 'destructive',
                    onPress: async () => {
                      try {
                        await LiveApi.flagChat(uid);
                        setIsFlagged(true);
                        showToast('Conversation flagged for safety review.', 'info');
                      } catch {
                        showToast('Could not report this conversation. Please try again.', 'error');
                      }
                    },
                  },
                  { text: 'Cancel', style: 'cancel' },
                ]);
              }}
              style={styles.backBtn}
            >
              <Ionicons
                name={isMuted ? 'notifications-off-outline' : 'ellipsis-horizontal'}
                size={20}
                color={colors.textSecondary}
              />
            </Pressable>
            <Pressable
              onPress={() => { void startCall(); }}
              disabled={!callRoom || startingCall}
              accessibilityRole="button"
              accessibilityLabel="Start video call"
              style={styles.backBtn}
            >
              <Ionicons name="videocam-outline" size={22} color={Palette.purple} />
            </Pressable>
          </View>
        </View>

        <FlatList
          ref={messageList}
          data={messages}
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          onContentSizeChange={() => {
            if (scrollOnNextContent.current && messages.length > 0) {
              scrollOnNextContent.current = false;
              messageList.current?.scrollToEnd({ animated: false });
            }
          }}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          ListHeaderComponent={partnerError || threadError || hasOlder ? <View>
            {partnerError ? <Pressable accessibilityRole="button" accessibilityLabel="Retry loading conversation profile" onPress={() => { void loadPartner(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not load the conversation profile. Tap to retry.</Text></Pressable> : null}
            {threadError ? <Pressable accessibilityRole="button" onPress={() => { void loadThread(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not refresh messages. Tap to retry.</Text></Pressable> : null}
            {hasOlder ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: loadingOlder, busy: loadingOlder }} disabled={loadingOlder} onPress={() => { void loadOlder(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: Palette.purple }}>{loadingOlder ? 'Loading older messages…' : 'Load older messages'}</Text></Pressable> : null}
          </View> : undefined}
          ListEmptyComponent={loadingThread ? <Text style={{ color: colors.textSecondary }}>Loading messages…</Text> : undefined}
          renderItem={({ item }) => {
            const isMe = String(item.senderId) === String(profile?.uid);
            const isCallInvite = callRoom && item.content === `[1:1 Video Call:${callRoom}]`;
            const meeting = parseScheduledMeeting(item.content || '');
            return (
              <View
                style={[
                  styles.bubble,
                  isMe ? styles.meBubble : styles.otherBubble,
                  {
                    backgroundColor: isMe ? Palette.purple : colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                {item.mediaUrl ? (
                  <Image source={{ uri: item.mediaUrl }} style={styles.mediaImg} />
                ) : null}
                {isCallInvite ? (
                  <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/video-call/[roomName]', params: { roomName: callRoom } })} style={{ paddingVertical: 10 }}>
                    <Text style={{ color: isMe ? '#FFF' : colors.text, fontWeight: '700' }}>Join video call</Text>
                  </Pressable>
                ) : meeting ? (
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: isMe ? '#FFF' : colors.text, fontWeight: '700' }}>{meeting.topic}</Text>
                    <Text style={{ color: isMe ? '#FFF' : colors.text }}>{new Date(meeting.scheduledTime).toLocaleString()}</Text>
                    {meeting.status === 'cancelled' || cancelledMeetings.has(meeting.id) ? (
                      <Text style={{ color: isMe ? '#FFF' : colors.textSecondary }}>Cancelled</Text>
                    ) : (
                      <Pressable accessibilityRole="button" accessibilityLabel="Join scheduled video call" onPress={() => router.push({ pathname: '/video-call/[roomName]', params: { roomName: meeting.roomName } })} style={{ minHeight: 44, justifyContent: 'center' }}>
                        <Text style={{ color: isMe ? '#FFF' : colors.text, fontWeight: '700' }}>Join video call</Text>
                      </Pressable>
                    )}
                  </View>
                ) : item.content ? (
                  <Text style={{ color: isMe ? '#FFF' : colors.text, fontSize: 14 }}>
                    {item.content}
                  </Text>
                ) : null}
              </View>
            );
          }}
        />

        {pendingImage ? <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12 }}>
          <Image source={{ uri: pendingImage }} style={{ width: 48, height: 48, borderRadius: 8 }} />
          <Text style={{ color: colors.text, flex: 1 }}>Image ready to send</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove attached image" disabled={sending} onPress={() => setPendingImage('')} style={{ padding: 12 }}><Ionicons name="close" size={20} color={colors.text} /></Pressable>
        </View> : null}
        <Text style={{ color: colors.textSecondary, fontSize: 11, paddingHorizontal: 16, paddingVertical: 4 }}>
          Image attachments use public links; anyone with the link can view them.
        </Text>
        <View
          style={[
            styles.composer,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          <Pressable onPress={handleSendImage} disabled={uploadingImage || sending} accessibilityRole="button" accessibilityLabel={uploadingImage ? 'Uploading image' : 'Attach image'} style={styles.attachBtn}>
            <Ionicons name="image-outline" size={22} color={Palette.purple} />
          </Pressable>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Message..."
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { color: colors.text }]}
          />
          <Pressable
            onPress={() => handleSend()}
            disabled={sending || uploadingImage || (!text.trim() && !pendingImage)}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            style={[styles.sendBtn, { backgroundColor: Palette.purple }]}
          >
            <Ionicons name="send" size={16} color="#FFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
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
  topTitle: { fontSize: 16, fontWeight: '800', flex: 1, textAlign: 'center' },
  list: { padding: 14, gap: 8 },
  bubble: {
    maxWidth: '78%',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  meBubble: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  otherBubble: { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  mediaImg: { width: 190, height: 190, borderRadius: 12 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  attachBtn: { padding: 4 },
  input: { flex: 1, fontSize: 14, minHeight: 36 },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

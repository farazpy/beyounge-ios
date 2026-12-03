import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/ThemeContext';
import { useToast } from '../../src/state/ToastContext';
import { LiveApi } from '../../src/services/apiClient';
import { DEFAULT_MALE_AVATAR, LiveStreamSummary } from '../../src/types/models';
import { Palette } from '../../src/theme/colors';
import { GlassCard } from '../../src/components/GlassCard';
import { PrimaryButton } from '../../src/components/PrimaryButton';

export default function LiveRoomScreen() {
  const { roomName, host } = useLocalSearchParams<{ roomName: string; host?: string }>();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();

  const isHost = host === '1';
  const [stream, setStream] = useState<LiveStreamSummary | null>(null);
  const [viewers, setViewers] = useState<
    Array<{ userId: string; userName: string; userPhotoUrl?: string }>
  >([]);
  const [tokenReady, setTokenReady] = useState(false);
  const [presenceError, setPresenceError] = useState(false);
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    if (!roomName) return;
    LiveApi.getLiveKitToken(roomName, isHost)
      .then((res) => {
        if (res.token || res.raw) setTokenReady(true);
      })
      .catch(() => {});

    const pulse = () => {
      LiveApi.heartbeatLiveStream(roomName)
        .then((res) => {
          setStream(res.stream);
          setViewers(res.viewers);
          setPresenceError(false);
        })
        .catch(() => setPresenceError(true));
    };
    pulse();
    const timer = setInterval(pulse, 6000);
    return () => clearInterval(timer);
  }, [roomName, isHost]);

  const handleEndOrLeave = async () => {
    if (ending) return;
    if (isHost && roomName) {
      setEnding(true);
      try {
        await LiveApi.endLiveStream(roomName);
        showToast('Live stream ended.', 'info');
      } catch {
        showToast('Could not end the live stream. Please try again.', 'error');
        setEnding(false);
        return;
      }
    }
    router.back();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: '#0A0A0F' }]}>
      <View style={styles.topOverlay}>
        <View style={styles.livePill}>
          <Text style={styles.liveText}>ROOM</Text>
        </View>
        <View style={styles.viewerPill}>
          <Ionicons name="eye" size={14} color="#FFF" />
          <Text style={styles.viewerText}>{viewers.length}</Text>
        </View>
        <Pressable onPress={handleEndOrLeave} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color="#FFF" />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <GlassCard style={styles.stageCard}>
          <Ionicons name="videocam" size={44} color={Palette.purpleLight} />
          <Text style={styles.title}>{stream?.title || 'Beyounge Live Room'}</Text>
          <Text style={styles.roomMeta}>
            Room: {roomName} · {tokenReady ? 'Token received' : 'Token unavailable'}
          </Text>
          <Text style={styles.note}>
            Video and audio are not connected in this version. Room presence and viewer information may still be available.
          </Text>
          {presenceError ? <Text style={styles.note}>Unable to refresh viewer information. Retrying…</Text> : null}
        </GlassCard>

        <GlassCard style={{ backgroundColor: '#151520', borderColor: '#2A2A3B' }}>
          <Text style={styles.sectionTitle}>Active Viewers ({viewers.length})</Text>
          {viewers.map((v) => (
            <View key={v.userId} style={styles.vRow}>
              <Image
                source={{ uri: v.userPhotoUrl || DEFAULT_MALE_AVATAR }}
                style={styles.vAvatar}
              />
              <Text style={styles.vName}>{v.userName}</Text>
            </View>
          ))}
        </GlassCard>

        <PrimaryButton
          title={isHost ? 'End Live Broadcast' : 'Leave Stream'}
          onPress={handleEndOrLeave}
          loading={ending}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topOverlay: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  livePill: {
    backgroundColor: Palette.red,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  liveText: { color: '#FFF', fontWeight: '800', fontSize: 12 },
  viewerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  viewerText: { color: '#FFF', fontWeight: '700', fontSize: 12 },
  closeBtn: { padding: 4 },
  content: { padding: 16, gap: 14 },
  stageCard: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 10,
    backgroundColor: '#151520',
    borderColor: '#2A2A3B',
  },
  title: { color: '#FFF', fontSize: 19, fontWeight: '800', textAlign: 'center' },
  roomMeta: { color: Palette.purpleLight, fontSize: 12, fontWeight: '700' },
  note: { color: '#9CA3AF', fontSize: 12, textAlign: 'center', lineHeight: 18 },
  sectionTitle: { color: '#FFF', fontSize: 15, fontWeight: '800', marginBottom: 8 },
  vRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  vAvatar: { width: 32, height: 32, borderRadius: 16 },
  vName: { color: '#E5E7EB', fontSize: 13, fontWeight: '600' },
});

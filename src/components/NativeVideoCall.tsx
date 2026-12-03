import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AudioSession, LiveKitRoom, VideoTrack, isTrackReference, registerGlobals, useConnectionState, useLocalParticipant, useTracks } from '@livekit/react-native';
import { Track } from 'livekit-client';
import { LiveApi } from '../services/apiClient';
import { Palette } from '../theme/colors';
import { withReadTimeout } from '../utils/withReadTimeout';

registerGlobals();

export function NativeVideoCall({ roomName, onLeave }: { roomName: string; onLeave: () => void }) {
  const [credentials, setCredentials] = useState<{ token: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [needsPermissionSettings, setNeedsPermissionSettings] = useState(false);

  useEffect(() => {
    let active = true;
    let audioStarted = false;
    (async () => {
      try {
        const result = await withReadTimeout(LiveApi.getLiveKitToken(roomName, true));
        if (!result.token) throw new Error('The call service did not return a token.');
        const url = result.url || 'wss://live.beyounge.com';
        if (!/^wss:\/\//i.test(url)) throw new Error('The call service returned an invalid server address.');
        if (!active) return;
        await AudioSession.startAudioSession();
        audioStarted = true;
        if (!active) {
          await AudioSession.stopAudioSession();
          return;
        }
        setCredentials({ token: result.token, url });
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to start the call.');
      }
    })();
    return () => {
      active = false;
      if (audioStarted) void AudioSession.stopAudioSession();
    };
  }, [roomName, attempt]);

  return (
    <SafeAreaView style={styles.safe}>
      {credentials && !error ? (
        <LiveKitRoom serverUrl={credentials.url} token={credentials.token} connect audio video
          onError={() => setError('Could not connect to the call. Check your connection and try again.')}
          onDisconnected={() => setError('The call disconnected. You can try joining again.')}
          onMediaDeviceFailure={() => {
            setError('Camera or microphone unavailable. Check iPhone permissions and try again.');
            setNeedsPermissionSettings(true);
          }}>
          <CallRoom onLeave={onLeave} />
        </LiveKitRoom>
      ) : (
        <View style={styles.center}>
          <Text accessibilityLiveRegion="polite" style={styles.message}>{error || 'Connecting to call…'}</Text>
          {error ? <Pressable accessibilityRole="button" style={styles.button} onPress={() => { setError(null); setNeedsPermissionSettings(false); setCredentials(null); setAttempt((n) => n + 1); }}><Text style={styles.label}>Try again</Text></Pressable> : null}
          {needsPermissionSettings ? <Pressable accessibilityRole="button" style={styles.button} onPress={() => { void Linking.openSettings().catch(() => setError('Open iPhone Settings and allow camera and microphone for Beyounge.')); }}><Text style={styles.label}>Open iPhone Settings</Text></Pressable> : null}
          <Pressable accessibilityRole="button" style={styles.button} onPress={onLeave}><Text style={styles.label}>Go back</Text></Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

function CallRoom({ onLeave }: { onLeave: () => void }) {
  const state = useConnectionState();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera]).filter(isTrackReference);
  const [error, setError] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState(false);
  const [pendingControl, setPendingControl] = useState<'microphone' | 'camera' | null>(null);
  const pendingControlRef = useRef<'microphone' | 'camera' | null>(null);

  const changeMedia = async (control: 'microphone' | 'camera', enabled: boolean) => {
    if (pendingControlRef.current) return;
    pendingControlRef.current = control;
    setPendingControl(control);
    setMediaError(false);
    try {
      if (control === 'microphone') await localParticipant.setMicrophoneEnabled(enabled);
      else await localParticipant.setCameraEnabled(enabled);
    } catch {
      setError(`Unable to change ${control}. Check iPhone permissions.`);
      setMediaError(true);
    } finally {
      pendingControlRef.current = null;
      setPendingControl(null);
    }
  };

  return (
    <View style={styles.room}>
      <Text style={styles.message} accessibilityLiveRegion="polite">{String(state)}</Text>
      <View style={styles.videos}>
        {tracks.length ? tracks.map((track) => (
          <View key={track.participant.identity} style={styles.video}>
            <VideoTrack trackRef={track} style={StyleSheet.absoluteFill} />
            <Text style={styles.name}>{track.participant.isLocal ? 'You' : track.participant.name || 'Participant'}</Text>
          </View>
        )) : <Text style={styles.message}>Waiting for video…</Text>}
      </View>
      {error ? <Text style={styles.message}>{error}</Text> : null}
      {mediaError ? <Pressable accessibilityRole="button" onPress={() => { void Linking.openSettings().catch(() => setError('Open iPhone Settings and allow camera and microphone for Beyounge.')); }} style={styles.settingsButton}><Text style={styles.settingsLabel}>Open iPhone Settings</Text></Pressable> : null}
      <View style={styles.controls}>
        <Pressable accessibilityRole="button" accessibilityLabel={isMicrophoneEnabled ? 'Mute microphone' : 'Turn on microphone'} accessibilityState={{ selected: isMicrophoneEnabled, disabled: pendingControl !== null, busy: pendingControl === 'microphone' }} disabled={pendingControl !== null} style={[styles.control, !isMicrophoneEnabled && styles.controlOff]} onPress={() => { void changeMedia('microphone', !isMicrophoneEnabled); }}><Ionicons name={isMicrophoneEnabled ? 'mic' : 'mic-off'} size={24} color="#fff" /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={isCameraEnabled ? 'Turn off camera' : 'Turn on camera'} accessibilityState={{ selected: isCameraEnabled, disabled: pendingControl !== null, busy: pendingControl === 'camera' }} disabled={pendingControl !== null} style={[styles.control, !isCameraEnabled && styles.controlOff]} onPress={() => { void changeMedia('camera', !isCameraEnabled); }}><Ionicons name={isCameraEnabled ? 'videocam' : 'videocam-off'} size={24} color="#fff" /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Leave call" style={[styles.control, { backgroundColor: Palette.red }]} onPress={onLeave}><Ionicons name="call" size={24} color="#fff" /></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0A0F' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 16 },
  room: { flex: 1, padding: 16, gap: 12 },
  videos: { flex: 1, gap: 8, justifyContent: 'center' },
  video: { flex: 1, minHeight: 120, backgroundColor: '#20202B', overflow: 'hidden', borderRadius: 16 },
  name: { position: 'absolute', bottom: 10, left: 12, color: '#fff', fontWeight: '700' },
  message: { color: '#fff', textAlign: 'center', fontSize: 15 },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 20, paddingVertical: 12 },
  control: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#343445', justifyContent: 'center', alignItems: 'center' },
  controlOff: { backgroundColor: '#6B2630' },
  settingsButton: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  settingsLabel: { color: Palette.purpleLight, fontWeight: '700' },
  button: { minHeight: 48, minWidth: 140, borderRadius: 24, backgroundColor: Palette.secondary, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  label: { color: '#fff', fontWeight: '700' },
});

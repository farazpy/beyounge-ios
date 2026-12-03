import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Palette } from '../../src/theme/colors';
import Constants from 'expo-constants';
import { useAuth } from '../../src/state/AuthContext';

export default function VideoCallScreen() {
  const { roomName } = useLocalSearchParams<{ roomName: string }>();
  const router = useRouter();
  const { user } = useAuth();

  // Expo Go does not contain LiveKit's native WebRTC modules.
  if (Constants.appOwnership !== 'expo' && roomName) {
    const NativeCall = require('../../src/components/NativeVideoCall').NativeVideoCall;
    return <NativeCall key={`${user?.uid || 'signed-out'}:${roomName}`} roomName={roomName} onLeave={() => router.back()} />;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.stage}>
        <Ionicons name="videocam-off-outline" size={48} color={Palette.purpleLight} />
        <Text style={styles.title}>Video calling is unavailable</Text>
        <Text style={styles.status}>
          Video calling requires a development or standalone build with LiveKit. Your camera and microphone have not been turned on.
        </Text>
        {roomName ? <Text style={styles.room}>Room: {roomName}</Text> : null}
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.button}>
          <Text style={styles.buttonText}>Go back</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0A0F' },
  stage: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 14 },
  title: { color: '#FFF', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  status: { color: '#D1D5DB', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  room: { color: Palette.purpleLight, fontSize: 12 },
  button: { minHeight: 48, minWidth: 140, borderRadius: 24, backgroundColor: Palette.secondary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, marginTop: 8 },
  buttonText: { color: '#FFF', fontWeight: '700' },
});

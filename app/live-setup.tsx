import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/theme/ThemeContext';
import { Palette } from '../src/theme/colors';
import { GlassCard } from '../src/components/GlassCard';
import { PrimaryButton } from '../src/components/PrimaryButton';

export default function LiveSetupScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [title, setTitle] = useState('Evening Strength & Conditioning Live');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.text }]}>Go Live</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <GlassCard style={styles.card}>
          <View style={styles.iconBox}>
            <Ionicons name="radio" size={34} color={Palette.red} />
          </View>
          <Text style={[styles.heading, { color: colors.text }]}>
            Broadcast Live Workout or Q&A
          </Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>
            Live video broadcasting is not available in this version yet.
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Stream Title"
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
          <PrimaryButton title="Broadcast unavailable" onPress={() => {}} disabled />
        </GlassCard>
      </ScrollView>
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
  content: { padding: 16 },
  card: { gap: 14 },
  iconBox: { alignItems: 'center', marginTop: 6 },
  heading: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  sub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  input: {
    height: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
});

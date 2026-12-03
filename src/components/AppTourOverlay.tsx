import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppMode } from '../state/ModeContext';
import { useTheme } from '../theme/ThemeContext';
import { Palette } from '../theme/colors';
import { GlassCard } from './GlassCard';
import { PrimaryButton } from './PrimaryButton';

interface TourStep {
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  badge: string;
}

const DISCOVER_STEPS: TourStep[] = [
  {
    title: 'Community Posts',
    description:
      'Browse workout updates, health achievements, and interactive posts shared by athletes worldwide.',
    icon: 'newspaper',
    badge: 'STEP 1 OF 6',
  },
  {
    title: 'Fitness Reels',
    description:
      'Watch short form workout reels, exercise tips, motivational clips, and community transformations.',
    icon: 'play-circle',
    badge: 'STEP 2 OF 6',
  },
  {
    title: 'Explore & Trainers',
    description:
      'Discover verified personal trainers, live sessions, trending workout styles, and challenges.',
    icon: 'compass',
    badge: 'STEP 3 OF 6',
  },
  {
    title: 'Athlete Community',
    description:
      'Join community discussions, check leaderboard rankings, and connect with training partners.',
    icon: 'people',
    badge: 'STEP 4 OF 6',
  },
  {
    title: 'AI Coach & Meal Scanner',
    description:
      'Tap the Sparkles icon in the top bar anytime for AI workouts, macro analysis, and daily check-ins.',
    icon: 'sparkles',
    badge: 'STEP 5 OF 6',
  },
  {
    title: 'Athlete Profile',
    description:
      'Manage your posts, reels, followers, biometrics, and privacy preferences.',
    icon: 'person',
    badge: 'STEP 6 OF 6',
  },
];

const FITME_STEPS: TourStep[] = [
  {
    title: 'Daily Activity Tracker',
    description:
      'Track your daily calorie targets, step count, active minutes, and water hydration in one dashboard.',
    icon: 'flash',
    badge: 'STEP 1 OF 6',
  },
  {
    title: 'Diet & Macro Nutrition',
    description:
      'Log meals by Breakfast, Lunch, Dinner, or Snack and track protein, carbs, and fats.',
    icon: 'restaurant',
    badge: 'STEP 2 OF 6',
  },
  {
    title: 'My Coach & Workout Plans',
    description:
      'Browse coaches, book 1:1 consultations, and follow personalized workout schedules.',
    icon: 'ribbon',
    badge: 'STEP 3 OF 6',
  },
  {
    title: 'Exercise Video Library',
    description:
      'Browse categorized exercises with form guides, target muscles, and live 9:16 workout player.',
    icon: 'barbell',
    badge: 'STEP 4 OF 6',
  },
  {
    title: 'AI Coach Companion',
    description:
      'Tap the Sparkles icon anytime for voice-guided coaching, schedule generation, and food estimation.',
    icon: 'sparkles',
    badge: 'STEP 5 OF 6',
  },
  {
    title: 'Athlete Profile & Goals',
    description:
      'View your fitness trajectory, muscle distribution analytics, and manage your account settings.',
    icon: 'person',
    badge: 'STEP 6 OF 6',
  },
];

/**
 * 6-step interactive App Tour overlay (mirrors AppTourOverlay.kt).
 */
export function AppTourOverlay() {
  const { appMode, showAppTour, completeAppTour } = useAppMode();
  const { colors } = useTheme();
  const [idx, setIdx] = useState(0);

  if (!showAppTour) return null;

  const steps = appMode === 'DISCOVER' ? DISCOVER_STEPS : FITME_STEPS;
  const current = steps[idx] ?? steps[0];

  const handleNext = () => {
    if (idx < steps.length - 1) {
      setIdx((p) => p + 1);
    } else {
      setIdx(0);
      completeAppTour().catch(() => {});
    }
  };

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <GlassCard style={styles.card}>
          <View style={styles.topRow}>
            <View style={[styles.badge, { backgroundColor: colors.primaryContainer }]}>
              <Text style={[styles.badgeText, { color: Palette.secondary }]}>{current.badge}</Text>
            </View>
            <Pressable
              onPress={() => {
                setIdx(0);
                completeAppTour().catch(() => {});
              }}
            >
              <Text style={[styles.skip, { color: colors.textSecondary }]}>Skip tour</Text>
            </Pressable>
          </View>

          <View style={[styles.iconBox, { backgroundColor: colors.primaryContainer }]}>
            <Ionicons name={current.icon} size={34} color={Palette.secondary} />
          </View>

          <Text style={[styles.title, { color: colors.text }]}>{current.title}</Text>
          <Text style={[styles.desc, { color: colors.textSecondary }]}>{current.description}</Text>

          <View style={styles.dots}>
            {steps.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  {
                    width: i === idx ? 20 : 7,
                    backgroundColor: i === idx ? Palette.primary : colors.border,
                  },
                ]}
              />
            ))}
          </View>

          <View style={styles.btnRow}>
            {idx > 0 && (
              <Pressable
                onPress={() => setIdx((p) => Math.max(0, p - 1))}
                style={[styles.backBtn, { borderColor: colors.border, backgroundColor: colors.fill }]}
              >
                <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
              </Pressable>
            )}
            <PrimaryButton
              title={idx === steps.length - 1 ? 'Start Training' : 'Next'}
              onPress={handleNext}
              style={styles.nextBtn}
            />
          </View>
        </GlassCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  card: { width: '100%', maxWidth: 380, padding: 22 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeText: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  skip: { fontSize: 13, fontWeight: '600' },
  iconBox: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 21, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  desc: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 18 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 18 },
  dot: { height: 7, borderRadius: 4 },
  btnRow: { flexDirection: 'row', gap: 10 },
  backBtn: {
    height: 52,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { fontSize: 14, fontWeight: '700' },
  nextBtn: { flex: 1 },
});

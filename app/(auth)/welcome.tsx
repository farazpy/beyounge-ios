import React, { useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { Palette, SemanticMetrics } from '../../src/theme/colors';
import { PrimaryButton } from '../../src/components/PrimaryButton';

interface SlideData {
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  image?: number;
}

const SLIDES: SlideData[] = [
  {
    title: 'Welcome to Beyounge',
    description: 'See your workouts, meals and daily activity in one place.',
    icon: 'flash',
    accent: Palette.primary,
    image: require('../../assets/images/login_illustration.png'),
  },
  {
    title: 'Log your training',
    description: 'Save your routines, record each set and follow your strength over time.',
    icon: 'barbell',
    accent: Palette.secondary,
    image: require('../../assets/images/register_illustration.png'),
  },
  {
    title: 'Train together',
    description: 'Share a training update or find a new routine in the community feed.',
    icon: 'people',
    accent: SemanticMetrics.steps,
  },
  {
    title: 'Meet your coach',
    description: 'Join a live session and talk through your training with a coach.',
    icon: 'videocam',
    accent: Palette.accentLime,
    image: require('../../assets/images/forgot_password_illustration.png'),
  },
  {
    title: 'Track your daily habits',
    description: 'Log meals and water, and track your steps on iPhone.',
    icon: 'water',
    accent: SemanticMetrics.water,
  },
];

export default function WelcomeOnboardingScreen() {
  const { colors, isDark } = useTheme();
  const { completeWelcome } = useAuth();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [fadeAnim] = useState(() => new Animated.Value(1));

  const goToSlide = (next: number) => {
    Haptics.selectionAsync().catch(() => {});
    Animated.sequence([
      Animated.timing(fadeAnim, { toValue: 0.4, duration: 90, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
    setCurrentSlide(next);
  };

  const handleNext = async () => {
    if (currentSlide < SLIDES.length - 1) {
      goToSlide(currentSlide + 1);
    } else {
      await completeWelcome();
    }
  };

  const slide = SLIDES[currentSlide];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      {isDark && (
        <LinearGradient
          colors={['rgba(99, 102, 241, 0.18)', 'rgba(139, 92, 246, 0.05)', 'transparent']}
          style={styles.glow}
        />
      )}

      <View style={styles.topBar}>
        <View
          style={[
            styles.brandPill,
            { backgroundColor: colors.primaryContainer, borderColor: colors.border },
          ]}
        >
          <Ionicons name="flash" size={13} color={Palette.secondary} />
          <Text style={[styles.brandPillText, { color: colors.onPrimaryContainer }]}>
            BEYOUNGE
          </Text>
        </View>

        {currentSlide < SLIDES.length - 1 && (
          <Pressable
            onPress={() => {
              completeWelcome().catch(() => {});
            }}
            style={[styles.skipBtn, { backgroundColor: colors.fill, borderColor: colors.border }]}
          >
            <Text style={[styles.skipText, { color: colors.textSecondary }]}>Skip</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.slideBody}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={[styles.slideInner, { opacity: fadeAnim }]}>
          <View
            style={[
              styles.illustrationCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            {slide.image ? (
              <Image source={slide.image} style={styles.illustrationImg} resizeMode="cover" />
            ) : (
              <View style={styles.iconHero}>
                <LinearGradient
                  colors={[slide.accent, Palette.primary]}
                  style={styles.iconCircle}
                >
                  <Ionicons name={slide.icon} size={54} color="#FFFFFF" />
                </LinearGradient>
                <Image
                  source={
                    isDark
                      ? require('../../assets/images/beyounge_logo_dark.png')
                      : require('../../assets/images/beyounge_logo_light.png')
                  }
                  style={styles.logoMark}
                  resizeMode="contain"
                />
              </View>
            )}
          </View>

          <Text style={[styles.title, { color: colors.text }]}>{slide.title}</Text>
          <Text style={[styles.desc, { color: colors.textSecondary }]}>{slide.description}</Text>
        </Animated.View>
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((_, idx) => {
            const active = idx === currentSlide;
            return (
              <Pressable key={idx} onPress={() => goToSlide(idx)} hitSlop={8}>
                <View
                  style={[
                    styles.dot,
                    {
                      width: active ? 26 : 8,
                      backgroundColor: active ? Palette.primary : colors.border,
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

        <PrimaryButton
          title={currentSlide === SLIDES.length - 1 ? 'Get Started' : 'Continue'}
          onPress={() => {
            handleNext().catch(() => {});
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 280 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  brandPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  skipBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  skipText: { fontSize: 13, fontWeight: '600' },
  slideBody: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  slideInner: { alignItems: 'center' },
  illustrationCard: {
    width: '100%',
    height: 280,
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  illustrationImg: { width: '100%', height: '100%' },
  iconHero: { alignItems: 'center', gap: 18 },
  iconCircle: {
    width: 112,
    height: 112,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoMark: { width: 150, height: 36 },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.6,
    textAlign: 'center',
    marginBottom: 10,
  },
  desc: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  footer: {
    paddingHorizontal: 22,
    paddingBottom: 24,
    gap: 20,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  dot: { height: 8, borderRadius: 4 },
});

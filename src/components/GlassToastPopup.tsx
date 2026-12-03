import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ToastTone, useToast } from '../state/ToastContext';
import { useTheme } from '../theme/ThemeContext';
import { Palette, SemanticMetrics } from '../theme/colors';

function getToneMeta(tone: ToastTone): {
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
} {
  switch (tone) {
    case 'success':
      return { icon: 'checkmark-circle', accent: SemanticMetrics.steps };
    case 'error':
      return { icon: 'alert-circle', accent: SemanticMetrics.danger };
    case 'water':
      return { icon: 'water', accent: SemanticMetrics.water };
    case 'workout':
      return { icon: 'barbell', accent: Palette.secondary };
    case 'nutrition':
      return { icon: 'restaurant', accent: SemanticMetrics.warm };
    case 'ai':
      return { icon: 'sparkles', accent: Palette.accentLime };
    case 'info':
    default:
      return { icon: 'information-circle', accent: Palette.primary };
  }
}

/**
 * Floating Beyounge glass toast pill (mirrors Android GlassToastPopup.kt).
 */
export function GlassToastPopup() {
  const { currentToast, dismissToast } = useToast();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(14));

  useEffect(() => {
    if (currentToast) {
      AccessibilityInfo.announceForAccessibility(currentToast.message);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, speed: 18 }),
      ]).start();
    } else {
      opacity.setValue(0);
      translateY.setValue(14);
    }
  }, [currentToast, opacity, translateY]);

  if (!currentToast) return null;

  const { icon, accent } = getToneMeta(currentToast.tone);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { bottom: Math.max(insets.bottom + 76, 92) }]}
    >
      <Animated.View
        style={[
          styles.pill,
          {
            opacity,
            transform: [{ translateY }],
            backgroundColor: isDark ? 'rgba(14, 13, 24, 0.94)' : 'rgba(255, 255, 255, 0.96)',
            borderColor: isDark ? 'rgba(99, 102, 241, 0.32)' : colors.border,
          },
        ]}
      >
        <Pressable onPress={dismissToast} accessibilityRole="button" accessibilityLabel={`${currentToast.message}. Dismiss notification`} style={styles.inner}>
          <Ionicons name={icon} size={18} color={accent} />
          <Text style={[styles.text, { color: colors.text }]} numberOfLines={2}>
            {currentToast.message}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 1000,
  },
  pill: {
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
    maxWidth: '100%',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  text: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
});

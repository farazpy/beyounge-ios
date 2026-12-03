import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { AppMode, useAppMode } from '../state/ModeContext';
import { useTheme } from '../theme/ThemeContext';
import { Palette } from '../theme/colors';

const PILL_WIDTH = 166;
const SEGMENT_WIDTH = (PILL_WIDTH - 6) / 2;

/**
 * Top-left animated Discover / FitMe mode switcher (mirrors Android ModeSelector.kt).
 * Uses Emerald accent when Discover is active and Electric Violet when FitMe is active.
 */
export function TopLeftModeSelector() {
  const { appMode, setAppMode } = useAppMode();
  const { colors, isDark } = useTheme();
  const [translateX] = useState(() => new Animated.Value(appMode === 'FITME' ? SEGMENT_WIDTH : 0));

  useEffect(() => {
    Animated.timing(translateX, {
      toValue: appMode === 'FITME' ? SEGMENT_WIDTH : 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [appMode, translateX]);

  const handleSelect = (mode: AppMode) => {
    if (mode === appMode) return;
    Haptics.selectionAsync().catch(() => {});
    setAppMode(mode);
  };

  const activeAccent = appMode === 'DISCOVER' ? Palette.emerald : Palette.secondary;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: isDark ? '#0A0A10' : colors.fill,
          borderColor: isDark ? `${activeAccent}45` : colors.border,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.indicator,
          {
            transform: [{ translateX }],
            backgroundColor: isDark ? '#171724' : colors.surface,
            borderColor: isDark ? `${activeAccent}60` : `${activeAccent}40`,
          },
        ]}
      />
      <Pressable onPress={() => handleSelect('DISCOVER')} style={styles.tab}>
        <Text
          style={[
            styles.label,
            {
              color:
                appMode === 'DISCOVER'
                  ? isDark
                    ? '#34D399'
                    : Palette.emerald
                  : colors.textSecondary,
              fontWeight: appMode === 'DISCOVER' ? '700' : '500',
            },
          ]}
        >
          Discover
        </Text>
      </Pressable>
      <Pressable onPress={() => handleSelect('FITME')} style={styles.tab}>
        <Text
          style={[
            styles.label,
            {
              color:
                appMode === 'FITME'
                  ? isDark
                    ? '#C4B5FD'
                    : Palette.secondary
                  : colors.textSecondary,
              fontWeight: appMode === 'FITME' ? '700' : '500',
            },
          ]}
        >
          FitMe
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: PILL_WIDTH,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  indicator: {
    position: 'absolute',
    left: 3,
    top: 3,
    bottom: 3,
    width: SEGMENT_WIDTH,
    borderRadius: 999,
    borderWidth: 1,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    zIndex: 2,
  },
  label: {
    fontSize: 13,
  },
});

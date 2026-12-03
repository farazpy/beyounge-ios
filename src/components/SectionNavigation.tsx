import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/ThemeContext';
import { useAppMode } from '../state/ModeContext';
import { Palette } from '../theme/colors';

export interface SectionDestination {
  key: string;
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  count?: number;
}

/**
 * Horizontal pill section bar (mirrors Android SectionNavigation.kt).
 */
export function SectionNavigation({
  sections,
  selectedKey,
  onSelect,
  accentColor,
}: {
  sections: SectionDestination[];
  selectedKey: string;
  onSelect: (key: string) => void;
  accentColor?: string;
}) {
  const { colors, isDark } = useTheme();
  const { appMode } = useAppMode();
  const activeAccent =
    accentColor ?? (appMode === 'DISCOVER' ? Palette.emerald : Palette.secondary);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      {sections.map((item) => {
        const active = item.key === selectedKey;
        const label =
          typeof item.count === 'number' ? `${item.title} · ${item.count}` : item.title;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onSelect(item.key);
            }}
            style={[
              styles.pill,
              {
                backgroundColor: active
                  ? `${activeAccent}${isDark ? '26' : '18'}`
                  : isDark
                  ? 'rgba(255,255,255,0.04)'
                  : colors.fill,
                borderColor: active ? activeAccent : colors.border,
              },
            ]}
          >
            <Ionicons
              name={item.icon}
              size={16}
              color={active ? activeAccent : colors.textSecondary}
            />
            <Text
              style={[
                styles.label,
                {
                  color: active ? (isDark ? '#FFFFFF' : activeAccent) : colors.textSecondary,
                  fontWeight: active ? '700' : '500',
                },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
      <View style={{ width: 6 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    gap: 8,
    paddingVertical: 4,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
  label: { fontSize: 13 },
});

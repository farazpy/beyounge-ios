import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFitness } from '../state/FitnessContext';
import { useTheme } from '../theme/ThemeContext';
import { Palette } from '../theme/colors';

export function FitnessSyncNotice() {
  const { errorMessage, refreshAll, isRefreshing } = useFitness();
  const { colors } = useTheme();
  if (!errorMessage) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 8 }}>
      <Text style={{ color: colors.text }}>{errorMessage}</Text>
      <Pressable accessibilityRole="button" disabled={isRefreshing} onPress={() => { void refreshAll(); }} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 4 }}>
        <Text style={{ color: Palette.purple, fontWeight: '700' }}>{isRefreshing ? 'Refreshing…' : 'Try again'}</Text>
      </Pressable>
    </View>
  );
}

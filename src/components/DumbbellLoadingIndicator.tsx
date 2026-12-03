import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Palette } from '../theme/colors';

interface DumbbellLoadingIndicatorProps {
  size?: number;
  color?: string;
  label?: string;
}

export function DumbbellLoadingIndicator({
  size = 28,
  color = Palette.secondary,
  label,
}: DumbbellLoadingIndicatorProps) {
  const [pulse] = useState(() => new Animated.Value(0.88));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.12,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.88,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.wrap} accessible accessibilityRole="progressbar" accessibilityLabel={label || 'Loading'} accessibilityState={{ busy: true }}>
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <Ionicons name="barbell" size={size} color={color} />
      </Animated.View>
      {label ? <Text style={{ color: '#9CA3AF', fontSize: 12, marginTop: 8 }}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

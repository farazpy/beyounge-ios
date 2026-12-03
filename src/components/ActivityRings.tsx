import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { FitnessRingColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';

interface ActivityRingsProps {
  moveProgress: number; // 0..1+
  exerciseProgress: number; // 0..1+
  standProgress: number; // 0..1+
  size?: number;
}

/**
 * Apple-style concentric Activity Rings in Beyounge's Purple & Indigo palette.
 */
export function ActivityRings({
  moveProgress,
  exerciseProgress,
  standProgress,
  size = 132,
}: ActivityRingsProps) {
  const { isDark } = useTheme();
  const center = size / 2;
  const strokeWidth = Math.max(8, Math.round(size * 0.085));
  const gap = strokeWidth + 3;

  const rings = [
    {
      radius: center - strokeWidth / 2 - 2,
      progress: Math.min(Math.max(moveProgress, 0), 1),
      color: FitnessRingColors.move,
    },
    {
      radius: center - strokeWidth / 2 - 2 - gap,
      progress: Math.min(Math.max(exerciseProgress, 0), 1),
      color: FitnessRingColors.exercise,
    },
    {
      radius: center - strokeWidth / 2 - 2 - gap * 2,
      progress: Math.min(Math.max(standProgress, 0), 1),
      color: FitnessRingColors.stand,
    },
  ];

  const trackOpacity = isDark ? 0.2 : 0.14;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        {rings.map((ring, idx) => {
          const circumference = 2 * Math.PI * ring.radius;
          const strokeDashoffset = circumference * (1 - ring.progress);
          return (
            <React.Fragment key={idx}>
              <Circle
                cx={center}
                cy={center}
                r={ring.radius}
                stroke={ring.color}
                strokeOpacity={trackOpacity}
                strokeWidth={strokeWidth}
                fill="none"
              />
              <Circle
                cx={center}
                cy={center}
                r={ring.radius}
                stroke={ring.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${circumference} ${circumference}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="none"
                rotation="-90"
                origin={`${center}, ${center}`}
              />
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

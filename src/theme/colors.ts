/**
 * Beyounge iOS Design System Color Tokens
 * Mirrors Android Color.kt & Theme.kt (Purple & Indigo + True AMOLED Dark Mode).
 */

export const Palette = {
  light: '#EDE9FE',
  secondary: '#8B5CF6',
  primary: '#6366F1',
  deep: '#4F46E5',
  forest: '#4338CA',
  darkVariant: '#0E0D18',
  dark: '#000000',
  accentLime: '#A855F7',
  purple: '#8B5CF6',
  purpleLight: '#C4B5FD',
  blue: '#0EA5E9',
  orange: '#F59E0B',
  emerald: '#10B981',
  red: '#FF3B30',
} as const;

export const FitnessRingColors = {
  move: '#4F46E5',
  moveGradient: ['#4338CA', '#6366F1'] as const,
  exercise: '#7C3AED',
  exerciseGradient: ['#6366F1', '#8B5CF6'] as const,
  stand: '#A855F7',
  standGradient: ['#8B5CF6', '#A855F7'] as const,
} as const;

export const SemanticMetrics = {
  steps: '#10B981',
  protein: '#8B5CF6',
  warm: '#F59E0B',
  water: '#0EA5E9',
  danger: '#FF3B30',
  success: '#6366F1',
  warning: '#7C3AED',
} as const;

export const Gradients = {
  primaryCta: ['#6366F1', '#8B5CF6'] as const,
  button: ['#4F46E5', '#7C3AED', '#8B5CF6'] as const,
  amoledCard: ['#10101A', '#08080D'] as const,
  lightCard: ['#FFFFFF', '#F9F8FD'] as const,
} as const;

export interface ThemeColors {
  isDark: boolean;
  primary: string;
  secondary: string;
  tertiary: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  border: string;
  fill: string;
  error: string;
  tabBarBg: string;
}

export const LightThemeColors: ThemeColors = {
  isDark: false,
  primary: '#5454C8',
  secondary: Palette.secondary,
  tertiary: Palette.deep,
  background: '#F5F5F9',
  surface: '#FFFFFF',
  surfaceElevated: '#FAFAFC',
  primaryContainer: '#E7E5FF',
  onPrimaryContainer: '#332F6B',
  text: '#201F2D',
  textSecondary: '#605F70',
  textTertiary: '#767487',
  border: '#DFDFE9',
  fill: '#EBEBF3',
  error: SemanticMetrics.danger,
  tabBarBg: 'rgba(255, 255, 255, 0.92)',
};

export const DarkThemeColors: ThemeColors = {
  isDark: true,
  primary: Palette.primary,
  secondary: Palette.secondary,
  tertiary: Palette.deep,
  background: '#000000', // True AMOLED Pure Black
  surface: '#0A0A0F', // Deep Obsidian Velvet Card
  surfaceElevated: '#13131C',
  primaryContainer: '#1D1B36',
  onPrimaryContainer: '#ECEAFF',
  text: '#F8F8FC',
  textSecondary: '#9393A8',
  textTertiary: '#6B6B80',
  border: '#1F1F2D',
  fill: '#1A1A26',
  error: SemanticMetrics.danger,
  tabBarBg: 'rgba(10, 10, 15, 0.94)',
};

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DarkThemeColors, LightThemeColors, ThemeColors } from './colors';

export type ThemePreference = 'SYSTEM' | 'DARK' | 'LIGHT';

const THEME_STORAGE_KEY = 'beyounge_theme_preference';

interface ThemeContextValue {
  preference: ThemePreference;
  isDark: boolean;
  colors: ThemeColors;
  setPreference: (pref: ThemePreference) => Promise<void>;
  storageError: boolean;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'SYSTEM',
  isDark: true,
  colors: DarkThemeColors,
  setPreference: async () => {},
  storageError: false,
});

/**
 * Provides Beyounge Light / True AMOLED Dark theme state persisted in AsyncStorage.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('SYSTEM');
  const [storageError, setStorageError] = useState(false);
  const changed = useRef(false);
  const writes = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((stored) => {
        if (!changed.current && (stored === 'SYSTEM' || stored === 'DARK' || stored === 'LIGHT')) {
          setPreferenceState(stored);
        }
      })
      .catch(() => { if (!changed.current) setStorageError(true); });
  }, []);

  const setPreference = async (pref: ThemePreference) => {
    changed.current = true;
    setPreferenceState(pref);
    try {
      writes.current = writes.current.catch(() => {}).then(() => AsyncStorage.setItem(THEME_STORAGE_KEY, pref));
      await writes.current;
      setStorageError(false);
    } catch {
      setStorageError(true);
      throw new Error('Could not save theme preference.');
    }
  };

  const isDark =
    preference === 'DARK' || (preference === 'SYSTEM' && systemScheme === 'dark');

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      isDark,
      colors: isDark ? DarkThemeColors : LightThemeColors,
      setPreference,
      storageError,
    }),
    [preference, isDark, storageError]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

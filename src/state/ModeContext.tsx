import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useToast } from './ToastContext';
import { useAuth } from './AuthContext';
import type { WorkoutExerciseLog } from '../types/models';

export type AppMode = 'DISCOVER' | 'FITME';

const MODE_STORAGE_KEY = 'beyounge_preferred_app_mode';
const TOUR_COMPLETED_KEY = 'beyounge_app_tour_completed';
const NEWLY_ONBOARDED_KEY = 'beyounge_is_newly_onboarded';

export interface ActiveWorkoutBannerState {
  title: string;
  startedAt: number;
  exercises?: WorkoutExerciseLog[];
  restUntil?: number | null;
}

interface ModeContextValue {
  appMode: AppMode;
  setAppMode: (mode: AppMode) => void;
  showAppTour: boolean;
  completeAppTour: () => Promise<void>;
  reopenAppTour: () => void;
  activeWorkout: ActiveWorkoutBannerState | null;
  setActiveWorkout: (w: ActiveWorkoutBannerState | null) => void;
}

const ModeContext = createContext<ModeContextValue>({
  appMode: 'FITME',
  setAppMode: () => {},
  showAppTour: false,
  completeAppTour: async () => {},
  reopenAppTour: () => {},
  activeWorkout: null,
  setActiveWorkout: () => {},
});

export function ModeProvider({ children }: { children: React.ReactNode }) {
  const [appMode, setAppModeState] = useState<AppMode>('FITME');
  const [showAppTour, setShowAppTour] = useState(false);
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutBannerState | null>(null);
  const router = useRouter();
  const { user } = useAuth();
  const { showToast } = useToast();
  const modeChanged = useRef(false);
  const modeWrites = useRef<Promise<void>>(Promise.resolve());
  const workoutOwner = useRef(user?.uid || null);

  useEffect(() => {
    const nextOwner = user?.uid || null;
    if (workoutOwner.current !== nextOwner) {
      // Clear a workout session that belongs to the previous authenticated user.
      setActiveWorkout(null);
      workoutOwner.current = nextOwner;
    }
  }, [user?.uid]);

  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(MODE_STORAGE_KEY),
      AsyncStorage.getItem(TOUR_COMPLETED_KEY),
      AsyncStorage.getItem(NEWLY_ONBOARDED_KEY),
    ])
      .then(([savedMode, tourDone, newlyOnboarded]) => {
        if (!active) return;
        if (!modeChanged.current && (savedMode === 'DISCOVER' || savedMode === 'FITME')) {
          setAppModeState(savedMode);
        }
        if (newlyOnboarded === 'true' && tourDone !== 'true') {
          setShowAppTour(true);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const setAppMode = (mode: AppMode) => {
    if (mode === appMode) return;
    modeChanged.current = true;
    setAppModeState(mode);
    modeWrites.current = modeWrites.current.catch(() => {}).then(() => AsyncStorage.setItem(MODE_STORAGE_KEY, mode));
    void modeWrites.current.catch(() => showToast('Could not save your preferred mode.', 'error'));
    if (mode === 'DISCOVER') {
      router.replace('/(tabs)/home');
    } else {
      router.replace('/(tabs)/tracker');
    }
  };

  const completeAppTour = async () => {
    setShowAppTour(false);
    await AsyncStorage.setItem(TOUR_COMPLETED_KEY, 'true');
    await AsyncStorage.setItem(NEWLY_ONBOARDED_KEY, 'false');
  };

  const reopenAppTour = () => setShowAppTour(true);

  return (
    <ModeContext.Provider
      value={{
        appMode,
        setAppMode,
        showAppTour,
        completeAppTour,
        reopenAppTour,
        activeWorkout,
        setActiveWorkout,
      }}
    >
      {children}
    </ModeContext.Provider>
  );
}

export function useAppMode(): ModeContextValue {
  return useContext(ModeContext);
}

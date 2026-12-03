import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Pedometer } from 'expo-sensors';
import { LiveApi } from '../services/apiClient';
import { OfflineCache } from '../services/offlineCache';
import {
  ActivityRecord,
  DailyMetricsSummary,
  ExerciseDefinition,
  NutritionLog,
  WorkoutExerciseLog,
  WorkoutLog,
} from '../types/models';
import { useAuth } from './AuthContext';

function withReadTimeout<T>(operation: Promise<T>, timeoutMs = 15000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Fitness data request timed out.')), timeoutMs);
    operation.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); }
    );
  });
}

function emptySummary(): DailyMetricsSummary {
  const now = new Date();
  const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  return {
    dateKey,
    steps: 0,
    caloriesBurned: 0,
    activeMinutes: 0,
    standHours: 0,
    waterMl: 0,
    caloriesIntake: 0,
    proteinGrams: 0,
  };
}

interface FitnessContextValue {
  summary: DailyMetricsSummary;
  nutritionLogs: NutritionLog[];
  workouts: WorkoutLog[];
  exercises: ExerciseDefinition[];
  activities: ActivityRecord[];
  isRefreshing: boolean;
  errorMessage: string | null;
  refreshAll: () => Promise<void>;
  logNutrition: (input: {
    type: 'water' | 'food' | 'calories';
    name: string;
    amountMl?: number;
    calories?: number;
    protein?: number;
    carbohydrates?: number;
    fat?: number;
  }, requestId?: string) => Promise<void>;
  removeNutritionLog: (id: string) => Promise<void>;
  saveWorkout: (input: {
    title: string;
    durationSeconds: number;
    exercises: WorkoutExerciseLog[];
  }, requestId: string) => Promise<void>;
  logManualSteps: (steps: number) => Promise<void>;
  requestStepTracking: () => Promise<'granted' | 'denied' | 'unavailable'>;
}

const FitnessContext = createContext<FitnessContextValue>({
  summary: emptySummary(),
  nutritionLogs: [],
  workouts: [],
  exercises: [],
  activities: [],
  isRefreshing: false,
  errorMessage: null,
  refreshAll: async () => {},
  logNutrition: async () => {},
  removeNutritionLog: async () => {},
  saveWorkout: async () => {},
  logManualSteps: async () => {},
  requestStepTracking: async () => 'unavailable',
});

export function FitnessProvider({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth();
  const [summary, setSummary] = useState<DailyMetricsSummary>(emptySummary);
  const summaryDate = useRef(summary.dateKey);
  useEffect(() => { summaryDate.current = summary.dateKey; }, [summary.dateKey]);
  const [nutritionLogs, setNutritionLogs] = useState<NutritionLog[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutLog[]>([]);
  const [exercises, setExercises] = useState<ExerciseDefinition[]>([]);
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [stepRefresh, setStepRefresh] = useState(0);
  const [stepAccess, setStepAccess] = useState(false);
  const currentUid = user?.uid ?? null;
  const activeUid = useRef(currentUid);
  useEffect(() => { activeUid.current = currentUid; }, [currentUid]);
  const refreshId = useRef(0);
  const cacheHydrated = useRef(false);

  const refreshAll = useCallback(async () => {
    const uid = user?.uid;
    if (!uid || !profile || profile.firebaseUid !== uid) return;
    const request = ++refreshId.current;
    const isCurrent = () => activeUid.current === uid && refreshId.current === request;
    setIsRefreshing(true);
    setErrorMessage(null);
    if (summaryDate.current !== emptySummary().dateKey) {
      setSummary(emptySummary());
      setNutritionLogs([]);
    }

    try {
      // Legacy queued operations have no owner or idempotency key. Keep them on disk,
      // but never replay them under an account that may not have created them.
      const requests = Promise.allSettled([
        withReadTimeout(LiveApi.getDashboardToday()),
        withReadTimeout(LiveApi.getWorkouts()),
        withReadTimeout(LiveApi.getExercises()),
        withReadTimeout(LiveApi.getActivities()),
      ]);
      if (!cacheHydrated.current) {
        const [cachedToday, cachedWorkouts, cachedExercises] = await withReadTimeout(Promise.all([
          OfflineCache.getJson<{ summary: DailyMetricsSummary; nutritionLogs: NutritionLog[] }>(`today_${uid}`),
          OfflineCache.getJson<WorkoutLog[]>(`workouts_${uid}`),
          OfflineCache.getJson<ExerciseDefinition[]>(`exercises_catalog_${uid}`),
        ]), 2000).catch(() => [null, null, null] as const);
        if (!isCurrent()) return;
        cacheHydrated.current = true;
        if (cachedToday?.summary.dateKey === emptySummary().dateKey) {
          setSummary(cachedToday.summary);
          setNutritionLogs(cachedToday.nutritionLogs);
        }
        if (cachedWorkouts) setWorkouts(cachedWorkouts);
        if (cachedExercises) setExercises(cachedExercises);
      }

      const [today, workoutData, catalog, activity] = await requests;
      if (!isCurrent()) return;
      if (today.status === 'fulfilled') {
        setSummary(today.value.summary);
        setNutritionLogs(today.value.nutritionLogs);
        void OfflineCache.setJson(`today_${uid}`, today.value);
      }
      if (workoutData.status === 'fulfilled') {
        setWorkouts(workoutData.value);
        void OfflineCache.setJson(`workouts_${uid}`, workoutData.value);
      }
      if (catalog.status === 'fulfilled') {
        setExercises(catalog.value);
        void OfflineCache.setJson(`exercises_catalog_${uid}`, catalog.value);
      }
      if (activity.status === 'fulfilled') setActivities(activity.value);
      if ([today, workoutData, catalog, activity].some((result) => result.status === 'rejected')) {
        setErrorMessage('Some fitness data could not be refreshed. Showing available data.');
      }
    } catch (err) {
      if (isCurrent()) setErrorMessage(err instanceof Error ? err.message : 'Failed to sync fitness data.');
    } finally {
      if (isCurrent()) setIsRefreshing(false);
    }
  }, [user, profile]);

  useEffect(() => {
    refreshId.current += 1;
    cacheHydrated.current = false;
    // Reset account-owned fitness data immediately when the authenticated UID changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSummary(emptySummary());
    setNutritionLogs([]);
    setWorkouts([]);
    setExercises([]);
    setActivities([]);
    setErrorMessage(null);
    setIsRefreshing(false);
  }, [currentUid]);

  useEffect(() => {
    // The initial request populates this provider's loading and error state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshAll().catch(() => {});
    return () => { refreshId.current += 1; };
  }, [refreshAll]);

  useEffect(() => {
    if (!user || !profile) return;
    let timer: ReturnType<typeof setTimeout>;
    const scheduleMidnight = () => {
      const next = new Date();
      next.setHours(24, 0, 0, 0);
      timer = setTimeout(() => { void refreshAll(); scheduleMidnight(); }, Math.max(1000, next.getTime() - Date.now() + 100));
    };
    scheduleMidnight();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && summaryDate.current !== emptySummary().dateKey) void refreshAll();
    });
    return () => { clearTimeout(timer); subscription.remove(); };
  }, [user, profile, refreshAll]);

  useEffect(() => {
    if (!stepAccess) return;
    const timer = setInterval(() => { if (AppState.currentState === 'active') setStepRefresh((value) => value + 1); }, 60000);
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') setStepRefresh((value) => value + 1); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [stepAccess]);

  // CoreMotion Pedometer live step sync (guarded cleanly if unavailable)
  useEffect(() => {
    if (!user || !profile || summary.dateKey !== emptySummary().dateKey) return;
    let mounted = true;
    (async () => {
      try {
        const available = await Pedometer.isAvailableAsync();
        if (!available || !mounted) { if (mounted) setStepAccess(false); return; }
        const perm = await Pedometer.getPermissionsAsync();
        if (mounted) setStepAccess(perm.granted);
        if (!perm.granted) return;
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const res = await Pedometer.getStepCountAsync(start, new Date());
        if (mounted && activeUid.current === user.uid && summary.dateKey === emptySummary().dateKey && res.steps > summary.steps) {
          await LiveApi.syncDailyHealth({
            date: summary.dateKey,
            steps: res.steps,
            activeCaloriesBurnedKcal: Math.round(res.steps * 0.04),
          });
          if (!mounted || activeUid.current !== user.uid) return;
          setSummary((prev) => prev.dateKey === summary.dateKey ? {
            ...prev,
            steps: Math.max(prev.steps, res.steps),
          } : prev);
        }
      } catch {
        // Simulator or restricted permission
      }
    })();
    return () => {
      mounted = false;
    };
  }, [user, profile, summary.dateKey, summary.steps, stepRefresh]);

  const requestStepTracking = async (): Promise<'granted' | 'denied' | 'unavailable'> => {
    if (!await Pedometer.isAvailableAsync()) return 'unavailable';
    const permission = await Pedometer.requestPermissionsAsync();
    setStepAccess(permission.granted);
    if (permission.granted) setStepRefresh((value) => value + 1);
    return permission.granted ? 'granted' : 'denied';
  };

  const logNutrition = async (input: {
    type: 'water' | 'food' | 'calories';
    name: string;
    amountMl?: number;
    calories?: number;
    protein?: number;
    carbohydrates?: number;
    fat?: number;
  }, requestId?: string) => {
    try {
      await LiveApi.addNutritionLog(input, requestId);
      await LiveApi.logActivity(`NUTRITION_${input.type.toUpperCase()}`, {
        name: input.name,
        calories: input.calories ?? 0,
        amountMl: input.amountMl ?? 0,
      }, requestId).catch(() => {});
      await refreshAll();
    } catch (err) {
      throw err;
    }
  };

  const removeNutritionLog = async (id: string) => {
    await LiveApi.deleteNutritionLog(id);
    await refreshAll();
  };

  const saveWorkout = async (input: {
    title: string;
    durationSeconds: number;
    exercises: WorkoutExerciseLog[];
  }, requestId: string) => {
    try {
      await LiveApi.saveWorkout(input, requestId);
      await LiveApi.logActivity('WORKOUT_COMPLETED', {
        title: input.title,
        durationSeconds: input.durationSeconds,
      }, requestId).catch(() => {});
      await refreshAll();
    } catch (err) {
      throw err;
    }
  };

  const logManualSteps = async (steps: number) => {
    if (!Number.isSafeInteger(steps) || steps < 0) throw new Error('Enter a valid whole-number step count.');
    if (summary.dateKey !== emptySummary().dateKey) {
      await refreshAll();
      throw new Error('Daily totals changed. Review today’s steps and try again.');
    }
    const effectiveSteps = Math.max(summary.steps, steps);
    const payload = {
      date: summary.dateKey,
      steps: effectiveSteps,
      activeCaloriesBurnedKcal: Math.round(effectiveSteps * 0.04),
    };
    try {
      await LiveApi.syncDailyHealth(payload);
      await LiveApi.logActivity('STEPS_SYNCED', { steps }).catch(() => {});
      await refreshAll();
    } catch (err) {
      throw err;
    }
  };

  return (
    <FitnessContext.Provider
      value={{
        summary,
        nutritionLogs,
        workouts,
        exercises,
        activities,
        isRefreshing,
        errorMessage,
        refreshAll,
        logNutrition,
        removeNutritionLog,
        saveWorkout,
        logManualSteps,
        requestStepTracking,
      }}
    >
      {children}
    </FitnessContext.Provider>
  );
}

export function useFitness(): FitnessContextValue {
  return useContext(FitnessContext);
}

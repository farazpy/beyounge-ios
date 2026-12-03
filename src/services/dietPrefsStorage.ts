import AsyncStorage from '@react-native-async-storage/async-storage';

export interface ExtendedDietPrefs {
  showMacros: boolean;
  showWater: boolean;
  showMealSlots: boolean;
  showHydrationCups: boolean;
  showSupplements: boolean;
  showQuickChips: boolean;
}

const KEY = 'beyounge_diet_layout_prefs_v2';
const SUPP_KEY = (uid: string, dateKey: string) => `beyounge_supplements_${uid}_${dateKey}`;
let preferenceWrite: Promise<void> = Promise.resolve();

export const DEFAULT_DIET_PREFS: ExtendedDietPrefs = {
  showMacros: true,
  showWater: true,
  showMealSlots: true,
  showHydrationCups: true,
  showSupplements: true,
  showQuickChips: true,
};

export const DietPrefsStorage = {
  async load(): Promise<ExtendedDietPrefs> {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (!raw) return DEFAULT_DIET_PREFS;
      return { ...DEFAULT_DIET_PREFS, ...(JSON.parse(raw) as Partial<ExtendedDietPrefs>) };
    } catch {
      return DEFAULT_DIET_PREFS;
    }
  },
  async save(next: ExtendedDietPrefs): Promise<void> {
    preferenceWrite = preferenceWrite.catch(() => {}).then(() => AsyncStorage.setItem(KEY, JSON.stringify(next)));
    await preferenceWrite;
  },
  async loadTakenSupplements(uid: string, dateKey: string): Promise<string[]> {
    const raw = await AsyncStorage.getItem(SUPP_KEY(uid, dateKey));
    if (!raw) return [];
    const arr = JSON.parse(raw) as string[];
    return Array.isArray(arr) ? arr : [];
  },
  async saveTakenSupplements(uid: string, dateKey: string, ids: string[]): Promise<void> {
    await AsyncStorage.setItem(SUPP_KEY(uid, dateKey), JSON.stringify(ids));
  },
};

/**
 * Nutrition log — AsyncStorage only (stays on device; no accounts or food APIs).
 * Backup/restore is a JSON file the user keeps themselves (see lib/nutrition.ts makeBackup / parseBackup).
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  makeBackup,
  mergeBackup,
  type NutritionBackup,
  type NutritionDailyMeta,
  type NutritionFoodEntry,
  type NutritionSettings,
  type NutritionTargets,
  type MealSlot,
} from '../lib/nutrition';
import { DEFAULT_TRACKED } from '../lib/nutrients';

const AS_ENTRIES_KEY = 'nutrition_food_entries';
const AS_DAILY_META_KEY = 'nutrition_daily_meta';
const AS_TARGETS_KEY = 'nutrition_targets';
const AS_SETTINGS_KEY = 'nutrition_settings';

function parseJson<T>(raw: string | null, fallback: T, ok: (v: unknown) => boolean): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return ok(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

const isObject = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v);

function parseSettings(raw: string | null): NutritionSettings {
  const s = parseJson<Partial<NutritionSettings>>(raw, {}, isObject);
  return {
    tracked: Array.isArray(s.tracked) ? s.tracked : [...DEFAULT_TRACKED],
    custom: Array.isArray(s.custom) ? s.custom : [],
  };
}

export function useNutritionLog() {
  const [entries, setEntries] = useState<NutritionFoodEntry[]>([]);
  const [dailyMeta, setDailyMeta] = useState<Record<string, NutritionDailyMeta>>({});
  const [targets, setTargets] = useState<NutritionTargets>({});
  const [settings, setSettings] = useState<NutritionSettings>({ tracked: [...DEFAULT_TRACKED], custom: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Latest values, so two quick taps (or the plan tab and the log tab) never overwrite each other.
  const entriesRef = useRef(entries);
  const metaRef = useRef(dailyMeta);
  entriesRef.current = entries;
  metaRef.current = dailyMeta;

  const reload = useCallback(async () => {
    try {
      const [eRaw, mRaw, tRaw, sRaw] = await Promise.all([
        AsyncStorage.getItem(AS_ENTRIES_KEY),
        AsyncStorage.getItem(AS_DAILY_META_KEY),
        AsyncStorage.getItem(AS_TARGETS_KEY),
        AsyncStorage.getItem(AS_SETTINGS_KEY),
      ]);
      const e = parseJson<NutritionFoodEntry[]>(eRaw, [], Array.isArray);
      const m = parseJson<Record<string, NutritionDailyMeta>>(mRaw, {}, isObject);
      entriesRef.current = e;
      metaRef.current = m;
      setEntries(e);
      setDailyMeta(m);
      setTargets(parseJson<NutritionTargets>(tRaw, {}, isObject));
      setSettings(parseSettings(sRaw));
      setError(null);
    } catch {
      setError('Could not load nutrition data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const persistEntries = useCallback(async (next: NutritionFoodEntry[]) => {
    entriesRef.current = next;
    setEntries(next);
    await AsyncStorage.setItem(AS_ENTRIES_KEY, JSON.stringify(next));
  }, []);

  const persistMeta = useCallback(async (next: Record<string, NutritionDailyMeta>) => {
    metaRef.current = next;
    setDailyMeta(next);
    await AsyncStorage.setItem(AS_DAILY_META_KEY, JSON.stringify(next));
  }, []);

  const addEntry = useCallback(
    async (input: NutritionEntryInput & { savedAt?: string }) => {
      // Re-read storage first: another tab (Plan) may have logged since this screen loaded.
      const stored = parseJson<NutritionFoodEntry[]>(await AsyncStorage.getItem(AS_ENTRIES_KEY), entriesRef.current, Array.isArray);
      const entry: NutritionFoodEntry = {
        ...input,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        savedAt: input.savedAt ?? new Date().toISOString(),
      };
      await persistEntries([...stored, entry]);
      return entry;
    },
    [persistEntries]
  );

  const updateEntry = useCallback(
    async (id: string, patch: Partial<Omit<NutritionFoodEntry, 'id'>>) => {
      await persistEntries(entriesRef.current.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    },
    [persistEntries]
  );

  const deleteEntry = useCallback(
    async (id: string) => {
      await persistEntries(entriesRef.current.filter((e) => e.id !== id));
    },
    [persistEntries]
  );

  const setWaterGlasses = useCallback(
    async (date: string, waterGlasses: number) => {
      const clamped = Math.max(0, Math.min(99, Math.round(waterGlasses)));
      await persistMeta({ ...metaRef.current, [date]: { waterGlasses: clamped } });
    },
    [persistMeta]
  );

  const getWaterGlasses = useCallback((date: string) => dailyMeta[date]?.waterGlasses ?? 0, [dailyMeta]);

  const saveTargets = useCallback(async (next: NutritionTargets) => {
    setTargets(next);
    await AsyncStorage.setItem(AS_TARGETS_KEY, JSON.stringify(next));
  }, []);

  const saveSettings = useCallback(async (next: NutritionSettings) => {
    setSettings(next);
    await AsyncStorage.setItem(AS_SETTINGS_KEY, JSON.stringify(next));
  }, []);

  const exportBackup = useCallback(
    () => makeBackup(entriesRef.current, metaRef.current, targets, settings),
    [targets, settings]
  );

  /** Merge a parsed backup into this device. Returns how many entries were added / replaced. */
  const importBackup = useCallback(
    async (backup: NutritionBackup) => {
      const merged = mergeBackup({ entries: entriesRef.current, dailyMeta: metaRef.current, targets, settings }, backup);
      await persistEntries(merged.entries);
      await persistMeta(merged.dailyMeta);
      await saveTargets(merged.targets);
      await saveSettings(merged.settings);
      return { added: merged.added, updated: merged.updated };
    },
    [targets, settings, persistEntries, persistMeta, saveTargets, saveSettings]
  );

  return {
    entries,
    dailyMeta,
    targets,
    settings,
    loading,
    error,
    reload,
    addEntry,
    updateEntry,
    deleteEntry,
    setWaterGlasses,
    getWaterGlasses,
    saveTargets,
    saveSettings,
    exportBackup,
    importBackup,
  };
}

export type NutritionEntryInput = {
  date: string;
  name: string;
  meal: MealSlot;
  portion?: string;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  nutrients?: Record<string, number>;
  fermented?: boolean;
  plants?: string[];
  source?: 'plan';
  estimated?: boolean;
};

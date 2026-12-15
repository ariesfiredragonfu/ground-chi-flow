/**
 * Nutrition log — AsyncStorage only (stays on device; no accounts or food APIs in v1).
 */

import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  NutritionDailyMeta,
  NutritionFoodEntry,
  NutritionTargets,
  MealSlot,
} from '../lib/nutrition';

const AS_ENTRIES_KEY = 'nutrition_food_entries';
const AS_DAILY_META_KEY = 'nutrition_daily_meta';
const AS_TARGETS_KEY = 'nutrition_targets';

function parseEntries(raw: string | null): NutritionFoodEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as NutritionFoodEntry[]) : [];
  } catch {
    return [];
  }
}

function parseDailyMeta(raw: string | null): Record<string, NutritionDailyMeta> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, NutritionDailyMeta>)
      : {};
  } catch {
    return {};
  }
}

function parseTargets(raw: string | null): NutritionTargets {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as NutritionTargets;
  } catch {
    return {};
  }
}

export function useNutritionLog() {
  const [entries, setEntries] = useState<NutritionFoodEntry[]>([]);
  const [dailyMeta, setDailyMeta] = useState<Record<string, NutritionDailyMeta>>({});
  const [targets, setTargets] = useState<NutritionTargets>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [eRaw, mRaw, tRaw] = await Promise.all([
          AsyncStorage.getItem(AS_ENTRIES_KEY),
          AsyncStorage.getItem(AS_DAILY_META_KEY),
          AsyncStorage.getItem(AS_TARGETS_KEY),
        ]);
        if (cancelled) return;
        setEntries(parseEntries(eRaw));
        setDailyMeta(parseDailyMeta(mRaw));
        setTargets(parseTargets(tRaw));
        setError(null);
      } catch {
        if (!cancelled) setError('Could not load nutrition data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistEntries = useCallback(async (next: NutritionFoodEntry[]) => {
    setEntries(next);
    await AsyncStorage.setItem(AS_ENTRIES_KEY, JSON.stringify(next));
  }, []);

  const addEntry = useCallback(
    async (input: Omit<NutritionFoodEntry, 'id' | 'savedAt'> & { savedAt?: string }) => {
      const entry: NutritionFoodEntry = {
        ...input,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        savedAt: input.savedAt ?? new Date().toISOString(),
      };
      const next = [...entries, entry];
      await persistEntries(next);
      return entry;
    },
    [entries, persistEntries]
  );

  const updateEntry = useCallback(
    async (id: string, patch: Partial<Omit<NutritionFoodEntry, 'id'>>) => {
      const next = entries.map((e) => (e.id === id ? { ...e, ...patch } : e));
      await persistEntries(next);
    },
    [entries, persistEntries]
  );

  const deleteEntry = useCallback(
    async (id: string) => {
      const next = entries.filter((e) => e.id !== id);
      await persistEntries(next);
    },
    [entries, persistEntries]
  );

  const setWaterGlasses = useCallback(
    async (date: string, waterGlasses: number) => {
      const clamped = Math.max(0, Math.min(99, Math.round(waterGlasses)));
      const next = { ...dailyMeta, [date]: { waterGlasses: clamped } };
      setDailyMeta(next);
      await AsyncStorage.setItem(AS_DAILY_META_KEY, JSON.stringify(next));
    },
    [dailyMeta]
  );

  const getWaterGlasses = useCallback(
    (date: string) => dailyMeta[date]?.waterGlasses ?? 0,
    [dailyMeta]
  );

  const saveTargets = useCallback(async (next: NutritionTargets) => {
    setTargets(next);
    await AsyncStorage.setItem(AS_TARGETS_KEY, JSON.stringify(next));
  }, []);

  return {
    entries,
    targets,
    loading,
    error,
    addEntry,
    updateEntry,
    deleteEntry,
    setWaterGlasses,
    getWaterGlasses,
    saveTargets,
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
};
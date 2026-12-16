/**
 * Finances log — AsyncStorage only (stays on device; no bank linking in v1).
 */

import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FinanceBudgets, FinanceMoneyEntry, MoneyKind } from '../lib/finances';
import { clampAmount, sanitizeCategory } from '../lib/finances';

const AS_ENTRIES_KEY = 'finance_money_entries';
const AS_BUDGETS_KEY = 'finance_budgets';

function parseEntries(raw: string | null): FinanceMoneyEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as FinanceMoneyEntry[]) : [];
  } catch {
    return [];
  }
}

function parseBudgets(raw: string | null): FinanceBudgets {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as FinanceBudgets;
  } catch {
    return {};
  }
}

export type FinanceEntryInput = {
  date: string;
  kind: MoneyKind;
  amount: number;
  category: string;
  note?: string;
};

export function useFinancesLog() {
  const [entries, setEntries] = useState<FinanceMoneyEntry[]>([]);
  const [budgets, setBudgets] = useState<FinanceBudgets>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [eRaw, bRaw] = await Promise.all([
          AsyncStorage.getItem(AS_ENTRIES_KEY),
          AsyncStorage.getItem(AS_BUDGETS_KEY),
        ]);
        if (cancelled) return;
        setEntries(parseEntries(eRaw));
        setBudgets(parseBudgets(bRaw));
        setError(null);
      } catch {
        if (!cancelled) setError('Could not load finance data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistEntries = useCallback(async (next: FinanceMoneyEntry[]) => {
    setEntries(next);
    await AsyncStorage.setItem(AS_ENTRIES_KEY, JSON.stringify(next));
  }, []);

  const addEntry = useCallback(
    async (input: Omit<FinanceMoneyEntry, 'id' | 'savedAt'> & { savedAt?: string }) => {
      const entry: FinanceMoneyEntry = {
        ...input,
        amount: clampAmount(input.amount),
        category: sanitizeCategory(input.category),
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
    async (id: string, patch: Partial<Omit<FinanceMoneyEntry, 'id'>>) => {
      const next = entries.map((e) => {
        if (e.id !== id) return e;
        const merged = { ...e, ...patch };
        if (patch.amount !== undefined) merged.amount = clampAmount(patch.amount);
        if (patch.category !== undefined) merged.category = sanitizeCategory(patch.category);
        return merged;
      });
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

  const saveBudgets = useCallback(async (next: FinanceBudgets) => {
    setBudgets(next);
    await AsyncStorage.setItem(AS_BUDGETS_KEY, JSON.stringify(next));
  }, []);

  return {
    entries,
    budgets,
    loading,
    error,
    addEntry,
    updateEntry,
    deleteEntry,
    saveBudgets,
  };
}
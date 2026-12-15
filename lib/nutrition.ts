/**
 * Nutrition log — types, validation, aggregation (device-local; no food DB).
 */

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export const MEAL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export const MEAL_LABELS: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

export interface NutritionFoodEntry {
  id: string;
  date: string;
  name: string;
  meal: MealSlot;
  portion?: string;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  savedAt: string;
}

export interface NutritionDailyMeta {
  waterGlasses: number;
}

export interface NutritionTargets {
  calories?: number;
  protein?: number;
}

export interface MacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const MACRO_RANGES = {
  calories: { min: 0, max: 10_000 },
  protein: { min: 0, max: 1_000 },
  carbs: { min: 0, max: 1_000 },
  fat: { min: 0, max: 1_000 },
} as const;

export type MacroField = keyof typeof MACRO_RANGES;

export function validateMacro(field: MacroField, value: number): boolean {
  const { min, max } = MACRO_RANGES[field];
  return value >= min && value <= max;
}

export function parseOptionalMacro(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return undefined;
  return n;
}

export function clampMacro(field: MacroField, value: number): number {
  const { min, max } = MACRO_RANGES[field];
  return Math.min(max, Math.max(min, value));
}

export function dateKeyFromDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function shiftDateKey(key: string, deltaDays: number): string {
  const d = new Date(`${key}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return dateKeyFromDate(d);
}

export function formatDisplayDate(key: string): string {
  const d = new Date(`${key}T12:00:00.000Z`);
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function emptyTotals(): MacroTotals {
  return { calories: 0, protein: 0, carbs: 0, fat: 0 };
}

export function sumTotals(entries: NutritionFoodEntry[]): MacroTotals {
  return entries.reduce(
    (acc, e) => ({
      calories: acc.calories + (e.calories ?? 0),
      protein: acc.protein + (e.protein ?? 0),
      carbs: acc.carbs + (e.carbs ?? 0),
      fat: acc.fat + (e.fat ?? 0),
    }),
    emptyTotals()
  );
}

export function entriesForDate(entries: NutritionFoodEntry[], date: string): NutritionFoodEntry[] {
  return entries
    .filter((e) => e.date === date)
    .sort((a, b) => a.savedAt.localeCompare(b.savedAt));
}

export function groupByMeal(entries: NutritionFoodEntry[]): Record<MealSlot, NutritionFoodEntry[]> {
  const grouped: Record<MealSlot, NutritionFoodEntry[]> = {
    breakfast: [],
    lunch: [],
    dinner: [],
    snack: [],
  };
  for (const e of entries) {
    grouped[e.meal].push(e);
  }
  return grouped;
}

/** Recent unique food names by most recently logged. */
export function recentFoodNames(entries: NutritionFoodEntry[], limit = 8): string[] {
  const seen = new Set<string>();
  const sorted = [...entries].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const names: string[] = [];
  for (const e of sorted) {
    const key = e.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    names.push(e.name.trim());
    if (names.length >= limit) break;
  }
  return names;
}

export function progressRatio(current: number, target: number | undefined): number | null {
  if (target === undefined || target <= 0) return null;
  return Math.min(1, current / target);
}

export function runNutritionSelfTest(): string[] {
  const errors: string[] = [];

  if (!validateMacro('calories', 500) || validateMacro('calories', 20_000)) {
    errors.push('validateMacro calories');
  }
  if (shiftDateKey('2026-01-31', 1) !== '2026-02-01') {
    errors.push('shiftDateKey month rollover');
  }

  const sample: NutritionFoodEntry[] = [
    {
      id: '1',
      date: '2026-01-01',
      name: 'Oats',
      meal: 'breakfast',
      calories: 300,
      protein: 10,
      savedAt: '2026-01-01T08:00:00.000Z',
    },
    {
      id: '2',
      date: '2026-01-01',
      name: 'Salad',
      meal: 'lunch',
      calories: 400,
      protein: 15,
      savedAt: '2026-01-01T12:00:00.000Z',
    },
  ];
  const totals = sumTotals(sample);
  if (totals.calories !== 700 || totals.protein !== 25) {
    errors.push('sumTotals');
  }
  const recent = recentFoodNames([...sample, { ...sample[0], id: '3', savedAt: '2026-01-02T08:00:00.000Z' }]);
  if (recent[0] !== 'Oats' || recent.length > 2) {
    errors.push('recentFoodNames');
  }

  return errors;
}
/**
 * Extra nutrients a user can choose to track (beyond calories / protein / carbs / fat).
 *
 * Each one has a unit, a sane input range and a "kind":
 *   goal  = more is the aim (fiber, potassium, vitamins): the bar fills toward the target
 *   limit = stay under it (sugar, sodium, saturated fat): the bar turns amber past the limit
 * `suggested` is only a starting hint shown in the targets form (general adult guidance), never applied silently.
 */

export type NutrientKind = 'goal' | 'limit';

export interface NutrientDef {
  id: string;
  label: string;
  short: string;
  unit: string;
  kind: NutrientKind;
  max: number;
  suggested?: string;
  custom?: boolean;
}

export const NUTRIENT_CATALOG: NutrientDef[] = [
  { id: 'fiber', label: 'Fiber', short: 'Fiber', unit: 'g', kind: 'goal', max: 200, suggested: '21–38 g/day (see Gut Health)' },
  { id: 'sugar', label: 'Sugar', short: 'Sugar', unit: 'g', kind: 'limit', max: 1000 },
  { id: 'addedSugar', label: 'Added sugar', short: 'Added sug.', unit: 'g', kind: 'limit', max: 1000, suggested: 'under 25–36 g/day' },
  { id: 'sodium', label: 'Sodium (salt)', short: 'Sodium', unit: 'mg', kind: 'limit', max: 20000, suggested: 'under 2,300 mg/day' },
  { id: 'satFat', label: 'Saturated fat', short: 'Sat. fat', unit: 'g', kind: 'limit', max: 500 },
  { id: 'cholesterol', label: 'Cholesterol', short: 'Chol.', unit: 'mg', kind: 'limit', max: 5000 },
  { id: 'potassium', label: 'Potassium', short: 'Potass.', unit: 'mg', kind: 'goal', max: 20000 },
  { id: 'calcium', label: 'Calcium', short: 'Calcium', unit: 'mg', kind: 'goal', max: 10000 },
  { id: 'iron', label: 'Iron', short: 'Iron', unit: 'mg', kind: 'goal', max: 500 },
  { id: 'magnesium', label: 'Magnesium', short: 'Magnes.', unit: 'mg', kind: 'goal', max: 5000 },
  { id: 'vitaminD', label: 'Vitamin D', short: 'Vit D', unit: 'mcg', kind: 'goal', max: 2500 },
  { id: 'vitaminC', label: 'Vitamin C', short: 'Vit C', unit: 'mg', kind: 'goal', max: 10000 },
  { id: 'vitaminB12', label: 'Vitamin B12', short: 'B12', unit: 'mcg', kind: 'goal', max: 5000 },
  { id: 'omega3', label: 'Omega-3', short: 'Omega-3', unit: 'g', kind: 'goal', max: 100 },
  { id: 'caffeine', label: 'Caffeine', short: 'Caffeine', unit: 'mg', kind: 'limit', max: 5000, suggested: 'under 400 mg/day' },
];

/** Fiber is on by default: it is the gut-health number the app already teaches. */
export const DEFAULT_TRACKED: string[] = ['fiber'];

export interface CustomNutrient {
  id: string;
  label: string;
  unit: string;
  kind: NutrientKind;
}

const UNITS = ['g', 'mg', 'mcg', 'IU', 'servings', 'cups'];
export const CUSTOM_UNITS = UNITS;

export function customToDef(c: CustomNutrient): NutrientDef {
  return { id: c.id, label: c.label, short: c.label.slice(0, 9), unit: c.unit, kind: c.kind, max: 100000, custom: true };
}

export function allNutrients(custom: CustomNutrient[] = []): NutrientDef[] {
  return [...NUTRIENT_CATALOG, ...custom.map(customToDef)];
}

export function nutrientById(id: string, custom: CustomNutrient[] = []): NutrientDef | undefined {
  return allNutrients(custom).find((n) => n.id === id);
}

/** Tracked ids that still exist, in catalog order, custom ones last. */
export function trackedDefs(tracked: string[], custom: CustomNutrient[] = []): NutrientDef[] {
  const set = new Set(tracked);
  return allNutrients(custom).filter((n) => set.has(n.id));
}

/** A stable id for a user-named nutrient ("Vitamin K" -> "c_vitamin_k"); never clashes with the catalog. */
export function customId(label: string, existing: string[]): string {
  const base = `c_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'item'}`;
  let id = base;
  let i = 2;
  while (existing.includes(id)) id = `${base}_${i++}`;
  return id;
}

export function validNutrientValue(def: NutrientDef, n: number): boolean {
  return Number.isFinite(n) && n >= 0 && n <= def.max;
}

/** 1 decimal at most, so totals don't show 12.300000000000001. */
export function roundNutrient(n: number): number {
  return Math.round(n * 10) / 10;
}

export type NutrientStatus = 'none' | 'under' | 'met' | 'over';

/** How a day's total compares with its target (goal) or limit. */
export function nutrientStatus(def: NutrientDef, total: number, target?: number): NutrientStatus {
  if (target === undefined || target <= 0) return 'none';
  if (def.kind === 'limit') return total > target ? 'over' : 'under';
  return total >= target ? 'met' : 'under';
}

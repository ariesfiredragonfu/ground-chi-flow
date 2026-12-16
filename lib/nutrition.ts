/**
 * Nutrition log — types, validation, aggregation (device-local; no food DB).
 */
import { formatDateKey, localDateKey, runDatesSelfTest, shiftDateKey } from './dates';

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
  /** Extra tracked nutrients by id (see lib/nutrients.ts), e.g. { fiber: 8, sodium: 230 }. */
  nutrients?: Record<string, number>;
  /** Contains a fermented food (sauerkraut, kefir, yogurt with live cultures, kimchi, miso...). */
  fermented?: boolean;
  /** Plant foods in it, for the weekly "30 different plants" count. */
  plants?: string[];
  /** Logged with one tap from the 7-day plan (numbers are a rough estimate). */
  source?: 'plan';
  estimated?: boolean;
  savedAt: string;
}

export interface NutritionDailyMeta {
  waterGlasses: number;
}

export interface NutritionTargets {
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  /** Daily target (goal) or limit, by nutrient id. */
  nutrients?: Record<string, number>;
  /** Glasses of water per day. */
  water?: number;
}

/** Singular/plural label for a water count display (e.g. "1 glass" not "1 glasses"). */
export function waterCountLabel(glasses: number): string {
  return glasses === 1 ? 'glass' : 'glasses';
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

/** Local calendar day (not UTC: after 7 PM Eastern the UTC date is already tomorrow). */
export function dateKeyFromDate(d: Date): string {
  return localDateKey(d);
}

export { shiftDateKey };

export function formatDisplayDate(key: string): string {
  return formatDateKey(key);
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
  if (waterCountLabel(1) !== 'glass' || waterCountLabel(2) !== 'glasses') {
    errors.push('waterCountLabel');
  }
  errors.push(...runDatesSelfTest());
  if (dateKeyFromDate(new Date(2026, 11, 15, 20, 30)) !== '2026-12-15') {
    errors.push('dateKeyFromDate evening must stay on the local day');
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

  errors.push(...runExtrasSelfTest());
  return errors;
}

function runExtrasSelfTest(): string[] {
  const errors: string[] = [];
  const mk = (id: string, date: string, extra: Partial<NutritionFoodEntry> = {}): NutritionFoodEntry => ({
    id, date, name: id, meal: 'lunch', savedAt: `${date}T12:00:00.000Z`, ...extra,
  });
  const es = [
    mk('a', '2026-12-10', { calories: 500, nutrients: { fiber: 10, sodium: 300 }, fermented: true, plants: ['Apples', 'Oats'] }),
    mk('b', '2026-12-10', { calories: 300, nutrients: { fiber: 5.5 }, plants: ['apple', 'Lentils'] }),
    mk('c', '2026-12-12', { calories: 700, nutrients: { fiber: 2.2 }, plants: ['Blueberries'] }),
    mk('old', '2026-12-01', { calories: 999, plants: ['Kale'] }),
  ];
  const n = sumNutrients(es.slice(0, 2));
  if (n.fiber !== 15.5 || n.sodium !== 300) errors.push('sumNutrients');
  if (distinctPlants(es.slice(0, 2)).length !== 3) errors.push('distinctPlants should merge Apples/apple');
  if (plantKey('Blueberries') !== 'blueberry' || plantKey('Tomatoes') !== 'tomato' || plantKey(' Kale ') !== 'kale') {
    errors.push('plantKey');
  }
  const water: Record<string, number> = { '2026-12-14': 8, '2026-12-15': 8, '2026-12-16': 9, '2026-12-13': 2 };
  const w = weekSummary(es, (d) => water[d] ?? 0, '2026-12-16', 8);
  if (w.start !== '2026-12-10' || w.days.length !== 7) errors.push('weekSummary range');
  if (w.loggedDays !== 2 || w.avg.calories !== 750) errors.push(`weekSummary avg ${w.avg.calories} over ${w.loggedDays} days`);
  if (w.avgNutrients.fiber !== 8.9) errors.push(`weekSummary avg fiber ${w.avgNutrients.fiber}`);
  if (w.plants.length !== 4 || w.plants.includes('Kale')) errors.push(`weekSummary plants ${w.plants.join(',')}`);
  if (w.fermentedServings !== 1 || w.fermentedDays !== 1) errors.push('weekSummary fermented');
  if (w.waterDaysMet !== 3 || w.waterStreak !== 3) errors.push(`water met ${w.waterDaysMet} streak ${w.waterStreak}`);
  const b = makeBackup(es, { '2026-12-10': { waterGlasses: 4 } }, { calories: 2000, nutrients: { fiber: 30 } },
    { tracked: ['fiber', 'c_vitamin_k'], custom: [{ id: 'c_vitamin_k', label: 'Vitamin K', unit: 'mcg', kind: 'goal' }] });
  const parsed = parseBackup(JSON.stringify(b));
  if (parsed.entries.length !== 4 || parsed.entries[0].nutrients?.fiber !== 10 || parsed.settings.custom.length !== 1) errors.push('backup round trip');
  try { parseBackup('{"app":"other","entries":[]}'); errors.push('parseBackup accepted a foreign file'); } catch { /* expected */ }
  try { parseBackup('not json'); errors.push('parseBackup accepted junk'); } catch { /* expected */ }
  const bad = parseBackup(JSON.stringify({ ...b, entries: [{ id: 'x', name: 'x', date: 'yesterday', meal: 'lunch' }, ...b.entries] }));
  if (bad.entries.length !== 4) errors.push('parseBackup kept an entry with a bad date');
  const m = mergeBackup(
    { entries: [mk('a', '2026-12-10', { name: 'device copy' }), mk('z', '2026-12-11')], dailyMeta: { '2026-12-10': { waterGlasses: 6 } }, targets: { calories: 1800 }, settings: { tracked: ['sodium'], custom: [] } },
    parsed
  );
  if (m.entries.length !== 5 || m.added !== 3 || m.updated !== 1) errors.push(`merge counts ${m.entries.length}/${m.added}/${m.updated}`);
  if (m.dailyMeta['2026-12-10'].waterGlasses !== 6) errors.push('merge water keeps the higher count');
  if (m.targets.calories !== 1800 || m.targets.nutrients?.fiber !== 30) errors.push('merge targets');
  if (!m.settings.tracked.includes('sodium') || !m.settings.tracked.includes('c_vitamin_k')) errors.push('merge tracked');
  return errors;
}

// ---------------------------------------------------------------------------
// Extra nutrients, gut tags, the week view, and backup
// ---------------------------------------------------------------------------

/** Sum of every extra nutrient across entries (only ids that appear). */
export function sumNutrients(entries: NutritionFoodEntry[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries) {
    for (const [id, v] of Object.entries(e.nutrients ?? {})) {
      if (typeof v === 'number' && Number.isFinite(v)) out[id] = Math.round(((out[id] ?? 0) + v) * 10) / 10;
    }
  }
  return out;
}

/** Normalise a plant name so "Apples", "apple " and "APPLE" count once. */
export function plantKey(name: string): string {
  const k = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (k.endsWith('ies')) return `${k.slice(0, -3)}y`;
  if (k.endsWith('oes')) return k.slice(0, -2);
  if (k.endsWith('s') && !k.endsWith('ss') && k.length > 3) return k.slice(0, -1);
  return k;
}

/** Distinct plant foods across entries, display names, first spelling wins. */
export function distinctPlants(entries: NutritionFoodEntry[]): string[] {
  const seen = new Map<string, string>();
  for (const e of entries) {
    for (const p of e.plants ?? []) {
      const k = plantKey(p);
      if (k && !seen.has(k)) seen.set(k, p.trim());
    }
  }
  return [...seen.values()];
}

export interface DaySummary {
  date: string;
  entries: number;
  totals: MacroTotals;
  nutrients: Record<string, number>;
  water: number;
  fermented: number;
}

export interface WeekSummary {
  start: string;
  end: string;
  days: DaySummary[];
  /** Averages over days that have at least one food entry. */
  loggedDays: number;
  avg: MacroTotals;
  avgNutrients: Record<string, number>;
  plants: string[];
  fermentedServings: number;
  fermentedDays: number;
  waterDaysMet: number | null;
  /** Consecutive days up to `end` that reached the water target (null when no target). */
  waterStreak: number | null;
}

/** The 7 days ending on `end` (inclusive), oldest first. */
export function weekSummary(
  entries: NutritionFoodEntry[],
  waterFor: (date: string) => number,
  end: string,
  waterTarget?: number
): WeekSummary {
  const days: DaySummary[] = [];
  const inWeek: NutritionFoodEntry[] = [];
  for (let i = 6; i >= 0; i--) {
    const date = shiftDateKey(end, -i);
    const list = entries.filter((e) => e.date === date);
    inWeek.push(...list);
    days.push({
      date,
      entries: list.length,
      totals: sumTotals(list),
      nutrients: sumNutrients(list),
      water: waterFor(date),
      fermented: list.filter((e) => e.fermented).length,
    });
  }
  const logged = days.filter((d) => d.entries > 0);
  const n = logged.length || 1;
  const avg = emptyTotals();
  const avgNutrients: Record<string, number> = {};
  for (const d of logged) {
    avg.calories += d.totals.calories;
    avg.protein += d.totals.protein;
    avg.carbs += d.totals.carbs;
    avg.fat += d.totals.fat;
    for (const [id, v] of Object.entries(d.nutrients)) avgNutrients[id] = (avgNutrients[id] ?? 0) + v;
  }
  (Object.keys(avg) as (keyof MacroTotals)[]).forEach((k) => (avg[k] = Math.round(avg[k] / n)));
  for (const id of Object.keys(avgNutrients)) avgNutrients[id] = Math.round((avgNutrients[id] / n) * 10) / 10;

  let waterDaysMet: number | null = null;
  let waterStreak: number | null = null;
  if (waterTarget !== undefined && waterTarget > 0) {
    waterDaysMet = days.filter((d) => d.water >= waterTarget).length;
    waterStreak = 0;
    for (let i = 0; ; i++) {
      if (waterFor(shiftDateKey(end, -i)) >= waterTarget) waterStreak++;
      else break;
      if (i > 365) break;
    }
  }
  return {
    start: days[0].date,
    end,
    days,
    loggedDays: logged.length,
    avg,
    avgNutrients,
    plants: distinctPlants(inWeek),
    fermentedServings: inWeek.filter((e) => e.fermented).length,
    fermentedDays: days.filter((d) => d.fermented > 0).length,
    waterDaysMet,
    waterStreak,
  };
}

// --- backup -----------------------------------------------------------------

export const BACKUP_APP = 'groundchiflow-nutrition';
export const BACKUP_VERSION = 1;

export interface NutritionSettings {
  tracked: string[];
  custom: { id: string; label: string; unit: string; kind: 'goal' | 'limit' }[];
}

export interface NutritionBackup {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  entries: NutritionFoodEntry[];
  dailyMeta: Record<string, NutritionDailyMeta>;
  targets: NutritionTargets;
  settings: NutritionSettings;
}

export function makeBackup(
  entries: NutritionFoodEntry[],
  dailyMeta: Record<string, NutritionDailyMeta>,
  targets: NutritionTargets,
  settings: NutritionSettings,
  now = new Date()
): NutritionBackup {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), entries, dailyMeta, targets, settings };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanEntry(raw: unknown): NutritionFoodEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>;
  if (typeof e.id !== 'string' || typeof e.name !== 'string' || typeof e.date !== 'string' || !DATE_RE.test(e.date)) return null;
  if (!MEAL_SLOTS.includes(e.meal as MealSlot)) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
  const nutrients: Record<string, number> = {};
  if (e.nutrients && typeof e.nutrients === 'object') {
    for (const [k, v] of Object.entries(e.nutrients as Record<string, unknown>)) {
      const n = num(v);
      if (n !== undefined && /^[A-Za-z0-9_]{1,40}$/.test(k)) nutrients[k] = n;
    }
  }
  return {
    id: e.id.slice(0, 64),
    date: e.date,
    name: e.name.slice(0, 200),
    meal: e.meal as MealSlot,
    portion: typeof e.portion === 'string' ? e.portion.slice(0, 120) : undefined,
    calories: num(e.calories),
    protein: num(e.protein),
    carbs: num(e.carbs),
    fat: num(e.fat),
    nutrients: Object.keys(nutrients).length ? nutrients : undefined,
    fermented: e.fermented === true ? true : undefined,
    plants: Array.isArray(e.plants) ? (e.plants.filter((p) => typeof p === 'string').map((p) => (p as string).slice(0, 60)) as string[]) : undefined,
    source: e.source === 'plan' ? 'plan' : undefined,
    estimated: e.estimated === true ? true : undefined,
    savedAt: typeof e.savedAt === 'string' ? e.savedAt : new Date(0).toISOString(),
  };
}

/** Parse a backup file's text. Throws a plain-English Error when it isn't one. */
export function parseBackup(text: string): NutritionBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('That is not a GroundChiFlow backup (not valid JSON).');
  }
  const b = raw as Partial<NutritionBackup> & Record<string, unknown>;
  if (!b || b.app !== BACKUP_APP || !Array.isArray(b.entries)) {
    throw new Error('That is not a GroundChiFlow nutrition backup.');
  }
  if (typeof b.version === 'number' && b.version > BACKUP_VERSION) {
    throw new Error('This backup is from a newer version of the app. Update the app first.');
  }
  const entries = b.entries.map(cleanEntry).filter((e): e is NutritionFoodEntry => e !== null);
  const dailyMeta: Record<string, NutritionDailyMeta> = {};
  for (const [d, m] of Object.entries((b.dailyMeta ?? {}) as Record<string, unknown>)) {
    const w = (m as { waterGlasses?: unknown })?.waterGlasses;
    if (DATE_RE.test(d) && typeof w === 'number' && w >= 0 && w <= 99) dailyMeta[d] = { waterGlasses: Math.round(w) };
  }
  const settings = (b.settings ?? {}) as Partial<NutritionSettings>;
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: typeof b.exportedAt === 'string' ? b.exportedAt : '',
    entries,
    dailyMeta,
    targets: (b.targets && typeof b.targets === 'object' ? b.targets : {}) as NutritionTargets,
    settings: {
      tracked: Array.isArray(settings.tracked) ? settings.tracked.filter((t) => typeof t === 'string') : [],
      custom: Array.isArray(settings.custom)
        ? settings.custom.filter((c) => c && typeof c.id === 'string' && typeof c.label === 'string' && typeof c.unit === 'string')
            .map((c) => ({ id: c.id, label: c.label, unit: c.unit, kind: c.kind === 'limit' ? 'limit' : 'goal' }))
        : [],
    },
  };
}

/**
 * Merge a backup into what's on the device. Nothing on the device is deleted:
 * entries are matched by id (the backup's copy wins), water keeps the higher count per day,
 * targets and tracked nutrients from the backup fill in only what the device doesn't have.
 */
export function mergeBackup(
  current: { entries: NutritionFoodEntry[]; dailyMeta: Record<string, NutritionDailyMeta>; targets: NutritionTargets; settings: NutritionSettings },
  backup: NutritionBackup
): { entries: NutritionFoodEntry[]; dailyMeta: Record<string, NutritionDailyMeta>; targets: NutritionTargets; settings: NutritionSettings; added: number; updated: number } {
  const byId = new Map(current.entries.map((e) => [e.id, e]));
  let added = 0;
  let updated = 0;
  for (const e of backup.entries) {
    if (byId.has(e.id)) updated++;
    else added++;
    byId.set(e.id, e);
  }
  const dailyMeta = { ...current.dailyMeta };
  for (const [d, m] of Object.entries(backup.dailyMeta)) {
    dailyMeta[d] = { waterGlasses: Math.max(dailyMeta[d]?.waterGlasses ?? 0, m.waterGlasses) };
  }
  const targets: NutritionTargets = {
    ...backup.targets,
    ...Object.fromEntries(Object.entries(current.targets).filter(([, v]) => v !== undefined)),
    nutrients: { ...(backup.targets.nutrients ?? {}), ...(current.targets.nutrients ?? {}) },
  };
  const customIds = new Set(current.settings.custom.map((c) => c.id));
  const settings: NutritionSettings = {
    tracked: [...new Set([...current.settings.tracked, ...backup.settings.tracked])],
    custom: [...current.settings.custom, ...backup.settings.custom.filter((c) => !customIds.has(c.id))],
  };
  return { entries: [...byId.values()], dailyMeta, targets, settings, added, updated };
}

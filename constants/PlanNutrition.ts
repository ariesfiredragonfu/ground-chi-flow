/**
 * Rough nutrition for the 7-day meal plan, so "I ate this" can fill the log in one tap.
 *
 * Each plan meal is broken into the ingredients and amounts its recipe text lists. Per-ingredient numbers are
 * typical USDA FoodData Central values for that amount, rounded. They are ESTIMATES: brands, ripeness and how
 * much you actually served will differ, so every plan entry is saved with `estimated: true` and the app says so.
 * Where a recipe gives no amount (greens, roasted veggies, chicken or tofu) a stated default is used.
 *
 * This table is also the seed for the future "work it out from ingredients + portions" feature (see
 * docs/NUTRITION_ROADMAP.md): same shape, more foods.
 */
import type { MealSlot } from '../lib/nutrition';

export interface IngredientFacts {
  label: string;
  amount: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sodium: number; // mg
  /** Counts toward the weekly plant total, under this name. */
  plant?: string;
  fermented?: boolean;
}

export const INGREDIENTS: Record<string, IngredientFacts> = {
  oats: { label: 'Oats', amount: '1/2 cup dry (40 g)', kcal: 150, protein: 5, carbs: 27, fat: 2.5, fiber: 4, sodium: 0, plant: 'Oats' },
  chia1: { label: 'Chia seeds', amount: '1 tbsp (12 g)', kcal: 58, protein: 2, carbs: 5, fat: 3.7, fiber: 4.1, sodium: 2, plant: 'Chia seeds' },
  chia2: { label: 'Chia seeds', amount: '2 tbsp (24 g)', kcal: 117, protein: 4, carbs: 10, fat: 7.4, fiber: 8.2, sodium: 4, plant: 'Chia seeds' },
  elderberries: { label: 'Elderberries', amount: '1/4 cup (36 g)', kcal: 26, protein: 0.2, carbs: 6.6, fat: 0.2, fiber: 2.5, sodium: 2, plant: 'Elderberries' },
  ghee: { label: 'Ghee', amount: '1 tbsp (13 g)', kcal: 112, protein: 0, carbs: 0, fat: 12.7, fiber: 0, sodium: 0 },
  butter: { label: 'Butter (salted)', amount: '1 tbsp (14 g)', kcal: 102, protein: 0.1, carbs: 0, fat: 11.5, fiber: 0, sodium: 91 },
  lentils: { label: 'Lentils, cooked', amount: '1/2 cup (99 g)', kcal: 115, protein: 9, carbs: 20, fat: 0.4, fiber: 7.8, sodium: 2, plant: 'Lentils' },
  turmeric: { label: 'Turmeric', amount: '1 tsp (3 g)', kcal: 9, protein: 0.3, carbs: 2, fat: 0.1, fiber: 0.7, sodium: 1, plant: 'Turmeric' },
  apple: { label: 'Apple', amount: '1 medium (182 g)', kcal: 95, protein: 0.5, carbs: 25, fat: 0.3, fiber: 4.4, sodium: 2, plant: 'Apple' },
  greens: { label: 'Leafy greens', amount: '2 cups raw (60 g), assumed', kcal: 14, protein: 1.7, carbs: 2.2, fat: 0.2, fiber: 1.3, sodium: 47, plant: 'Leafy greens' },
  sauerkraut: { label: 'Sauerkraut', amount: '1/4 cup (35 g)', kcal: 7, protein: 0.3, carbs: 1.5, fat: 0, fiber: 1, sodium: 230, plant: 'Cabbage (sauerkraut)', fermented: true },
  grapes: { label: 'Red grapes', amount: '1 cup (151 g)', kcal: 104, protein: 1.1, carbs: 27, fat: 0.2, fiber: 1.4, sodium: 3, plant: 'Red grapes' },
  grapesQuarter: { label: 'Red grapes', amount: '1/4 cup (38 g)', kcal: 26, protein: 0.3, carbs: 7, fat: 0.1, fiber: 0.4, sodium: 1, plant: 'Red grapes' },
  darkChocolate: { label: 'Dark chocolate (70–85%)', amount: '1 oz (28 g)', kcal: 170, protein: 2.2, carbs: 13, fat: 12, fiber: 3.1, sodium: 6, plant: 'Cacao' },
  cocoa: { label: 'Cocoa powder', amount: '1 tbsp (5 g)', kcal: 12, protein: 1, carbs: 3, fat: 0.7, fiber: 1.8, sodium: 1, plant: 'Cacao' },
  greenBanana: { label: 'Green banana', amount: '1 medium (118 g)', kcal: 105, protein: 1.3, carbs: 27, fat: 0.4, fiber: 3.1, sodium: 1, plant: 'Banana' },
  onionHalf: { label: 'Onion', amount: '1/2 medium (55 g)', kcal: 22, protein: 0.6, carbs: 5, fat: 0.1, fiber: 0.9, sodium: 2, plant: 'Onion' },
  chicken: { label: 'Chicken breast, baked (or tofu)', amount: '4 oz cooked (113 g), assumed', kcal: 187, protein: 35, carbs: 0, fat: 4, fiber: 0, sodium: 84 },
  peanuts: { label: 'Peanuts, unsalted', amount: '1/4 cup (36 g)', kcal: 207, protein: 9.4, carbs: 5.9, fat: 18, fiber: 3.1, sodium: 6, plant: 'Peanuts' },
  roastedVeg: { label: 'Mixed roasted vegetables', amount: '1 1/2 cups, assumed, no oil', kcal: 80, protein: 3, carbs: 16, fat: 0.5, fiber: 5, sodium: 60, plant: 'Mixed vegetables' },
  herbalTea: { label: 'Herbal tea', amount: '1 cup', kcal: 2, protein: 0, carbs: 0.5, fat: 0, fiber: 0, sodium: 2 },
  coffee: { label: 'Black coffee', amount: '1 cup', kcal: 2, protein: 0.3, carbs: 0, fat: 0, fiber: 0, sodium: 5, plant: 'Coffee' },
};

export interface PlanMeal {
  day: number;
  meal: MealSlot;
  /** Short name for the log ("Oatmeal with chia and elderberries"). */
  name: string;
  ingredients: (keyof typeof INGREDIENTS)[];
}

/** Day 4 is the 16:8 fast: Morning -> breakfast, Break fast -> lunch, Dinner -> dinner, Snack -> snack. */
export const PLAN_MEALS: PlanMeal[] = [
  { day: 1, meal: 'breakfast', name: 'Oatmeal with chia, elderberries and ghee', ingredients: ['oats', 'chia1', 'elderberries', 'ghee'] },
  { day: 1, meal: 'lunch', name: 'Lentil soup with turmeric and an apple', ingredients: ['lentils', 'turmeric', 'apple'] },
  { day: 1, meal: 'dinner', name: 'Sautéed greens with sauerkraut and grapes', ingredients: ['greens', 'butter', 'sauerkraut', 'grapes'] },
  { day: 1, meal: 'snack', name: 'Dark chocolate and Rhodiola tea', ingredients: ['darkChocolate', 'herbalTea'] },
  { day: 2, meal: 'breakfast', name: 'Green banana smoothie', ingredients: ['greenBanana', 'chia1', 'cocoa'] },
  { day: 2, meal: 'lunch', name: 'Onion sauté with lentils', ingredients: ['onionHalf', 'lentils', 'ghee'] },
  { day: 2, meal: 'dinner', name: 'Baked chicken or tofu with sauerkraut and an apple', ingredients: ['chicken', 'turmeric', 'sauerkraut', 'apple'] },
  { day: 2, meal: 'snack', name: 'Peanuts and Coleus tea', ingredients: ['peanuts', 'herbalTea'] },
  { day: 3, meal: 'breakfast', name: 'Oats with elderberries and butter', ingredients: ['oats', 'elderberries', 'butter'] },
  { day: 3, meal: 'lunch', name: 'Salad with onion, chia and grapes', ingredients: ['greens', 'onionHalf', 'chia1', 'grapes'] },
  { day: 3, meal: 'dinner', name: 'Lentil patties with ghee and sauerkraut', ingredients: ['lentils', 'ghee', 'sauerkraut'] },
  { day: 3, meal: 'snack', name: "Dark chocolate and St. John's Wort tea", ingredients: ['darkChocolate', 'herbalTea'] },
  { day: 4, meal: 'breakfast', name: 'Black coffee and Coleus tea (fasting)', ingredients: ['coffee', 'herbalTea'] },
  { day: 4, meal: 'lunch', name: 'Break fast: green banana with ghee and elderberries', ingredients: ['greenBanana', 'ghee', 'elderberries'] },
  { day: 4, meal: 'dinner', name: 'Onion-lentil stew with turmeric and an apple', ingredients: ['onionHalf', 'lentils', 'turmeric', 'apple'] },
  { day: 4, meal: 'snack', name: 'Peanuts', ingredients: ['peanuts'] },
  { day: 5, meal: 'breakfast', name: 'Chia pudding with cocoa and grapes', ingredients: ['chia2', 'cocoa', 'grapesQuarter'] },
  { day: 5, meal: 'lunch', name: 'Sautéed greens with onion and sauerkraut', ingredients: ['greens', 'onionHalf', 'butter', 'sauerkraut'] },
  { day: 5, meal: 'dinner', name: 'Lentil-turmeric bowl and an apple', ingredients: ['lentils', 'turmeric', 'apple'] },
  { day: 5, meal: 'snack', name: 'Dark chocolate and Rhodiola tea', ingredients: ['darkChocolate', 'herbalTea'] },
  { day: 6, meal: 'breakfast', name: 'Oatmeal with chia, elderberries and ghee', ingredients: ['oats', 'chia1', 'elderberries', 'ghee'] },
  { day: 6, meal: 'lunch', name: 'Green banana with butter and grapes', ingredients: ['greenBanana', 'butter', 'grapes'] },
  { day: 6, meal: 'dinner', name: 'Onion stir-fry with greens and sauerkraut', ingredients: ['onionHalf', 'greens', 'sauerkraut', 'turmeric'] },
  { day: 6, meal: 'snack', name: 'Peanuts and Coleus tea', ingredients: ['peanuts', 'herbalTea'] },
  { day: 7, meal: 'breakfast', name: 'Green banana smoothie with elderberries', ingredients: ['greenBanana', 'chia1', 'cocoa', 'elderberries'] },
  { day: 7, meal: 'lunch', name: 'Lentil salad with onion and greens', ingredients: ['lentils', 'onionHalf', 'greens', 'ghee'] },
  { day: 7, meal: 'dinner', name: 'Turmeric-roasted veggies with sauerkraut and an apple', ingredients: ['roastedVeg', 'turmeric', 'sauerkraut', 'apple'] },
  { day: 7, meal: 'snack', name: "Dark chocolate and St. John's Wort tea", ingredients: ['darkChocolate', 'herbalTea'] },
];

export function planMeal(day: number, meal: MealSlot): PlanMeal | undefined {
  return PLAN_MEALS.find((m) => m.day === day && m.meal === meal);
}

export interface PlanEstimate {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  nutrients: { fiber: number; sodium: number };
  plants: string[];
  fermented: boolean;
  ingredients: { label: string; amount: string }[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function estimatePlanMeal(m: PlanMeal): PlanEstimate {
  const parts = m.ingredients.map((k) => INGREDIENTS[k]);
  const sum = (f: (x: IngredientFacts) => number) => r1(parts.reduce((a, x) => a + f(x), 0));
  const plants: string[] = [];
  for (const p of parts) if (p.plant && !plants.includes(p.plant)) plants.push(p.plant);
  return {
    calories: Math.round(sum((x) => x.kcal)),
    protein: sum((x) => x.protein),
    carbs: sum((x) => x.carbs),
    fat: sum((x) => x.fat),
    nutrients: { fiber: sum((x) => x.fiber), sodium: Math.round(sum((x) => x.sodium)) },
    plants,
    fermented: parts.some((p) => p.fermented),
    ingredients: parts.map((p) => ({ label: p.label, amount: p.amount })),
  };
}

export function runPlanNutritionSelfTest(): string[] {
  const errors: string[] = [];
  if (PLAN_MEALS.length !== 28) errors.push(`plan has ${PLAN_MEALS.length} meals, expected 28`);
  for (const m of PLAN_MEALS) {
    for (const k of m.ingredients) if (!INGREDIENTS[k]) errors.push(`unknown ingredient ${k} in day ${m.day} ${m.meal}`);
  }
  for (let d = 1; d <= 7; d++) {
    for (const slot of ['breakfast', 'lunch', 'dinner', 'snack'] as const) {
      if (!planMeal(d, slot)) errors.push(`missing day ${d} ${slot}`);
    }
  }
  const d1 = estimatePlanMeal(planMeal(1, 'breakfast')!);
  // oats 150 + chia 58 + elderberries 26 + ghee 112 = 346 kcal; fiber 4 + 4.1 + 2.5 = 10.6 g
  if (d1.calories !== 346 || d1.nutrients.fiber !== 10.6) errors.push(`day 1 breakfast estimate ${d1.calories} kcal / ${d1.nutrients.fiber} g fiber`);
  if (!estimatePlanMeal(planMeal(1, 'dinner')!).fermented) errors.push('sauerkraut meal not marked fermented');
  if (estimatePlanMeal(planMeal(1, 'breakfast')!).fermented) errors.push('oatmeal marked fermented');
  // Atwater sanity: kcal within 15% of 4P + 4C + 9F for every meal with more than 50 kcal
  for (const m of PLAN_MEALS) {
    const e = estimatePlanMeal(m);
    const atwater = 4 * e.protein + 4 * e.carbs + 9 * e.fat;
    if (e.calories > 50 && Math.abs(e.calories - atwater) / e.calories > 0.15) {
      errors.push(`day ${m.day} ${m.meal}: ${e.calories} kcal vs ${Math.round(atwater)} from macros`);
    }
  }
  return errors;
}

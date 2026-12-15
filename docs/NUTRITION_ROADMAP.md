# Nutrition: what's next

Shipped (Meals tab, Dec 2026): pick-what-you-track nutrients (catalog + your own), daily targets and
"stay under" limits, fiber / fermented / plant-diversity tracking, one-tap "I ate this" from the meal plan
(estimated from typical USDA values in `constants/PlanNutrition.ts`), the Week view, and backup / restore.

## Later

1. **Auto-estimate from ingredients and portions.** When someone types what they ate and how much
   (e.g. "1 cup oats, 1 tbsp chia"), fill the macro and nutrient fields automatically. The plan meals
   already work this way through the `INGREDIENTS` table; the next step is a larger offline food table
   (USDA FoodData Central export, bundled so it works without internet) plus a simple portion parser.
   Always shown as an estimate the user can edit.
2. **Coach link.** Once Coach is working well, let it read the week summary (`weekSummary` in
   `lib/nutrition.ts`) to suggest meals that close gaps (low fiber, few plants, sodium over the limit).
   Opt-in only; the log stays on the device by default.
3. **Plan estimates per serving size.** Let the user scale a plan meal (half / double) before logging.
4. **Reminders** for water and an evening "did you log today?" nudge (native only).

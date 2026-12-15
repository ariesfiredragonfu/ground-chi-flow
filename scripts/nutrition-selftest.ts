import { runNutritionSelfTest } from '../lib/nutrition';
import { runPlanNutritionSelfTest } from '../constants/PlanNutrition';

const errors = [...runNutritionSelfTest(), ...runPlanNutritionSelfTest()];
if (errors.length > 0) {
  console.error('nutrition self-test failed:\n', errors.join('\n'));
  process.exit(1);
}
console.log('nutrition self-test: OK');

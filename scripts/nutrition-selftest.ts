import { runNutritionSelfTest } from '../lib/nutrition';

const errors = runNutritionSelfTest();
if (errors.length > 0) {
  console.error('nutrition self-test failed:\n', errors.join('\n'));
  process.exit(1);
}
console.log('nutrition self-test: OK');
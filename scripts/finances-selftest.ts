import { runFinancesSelfTest } from '../lib/finances';

const errors = runFinancesSelfTest();
if (errors.length > 0) {
  console.error('finances self-test failed:\n', errors.join('\n'));
  process.exit(1);
}
console.log('finances self-test: OK');
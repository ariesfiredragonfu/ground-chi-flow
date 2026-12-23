import { runAccessSelfTest } from '../lib/access';

const errors = runAccessSelfTest();
if (errors.length > 0) {
  console.error('access self-test failed:\n', errors.join('\n'));
  process.exit(1);
}
console.log('access self-test: OK');

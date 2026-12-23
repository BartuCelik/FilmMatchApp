const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  globalIgnores(['dist/', '.expo/', '**/node_modules/', 'worker/.wrangler/']),
  expoConfig,
  prettierConfig,
  {
    // Existing violations, mostly in SwipeScreen. Remove each override once its warnings are fixed.
    rules: {
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    // Installed separately from the app, so the import resolver cannot see its packages.
    files: ['firestore-tests/**'],
    rules: { 'import/no-unresolved': 'off' },
  },
]);
